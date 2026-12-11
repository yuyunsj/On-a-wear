package com.onawear.store;

import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import static com.onawear.store.ApiFailure.*;

@RestController
@RequestMapping("/api")
class ModelAssets {
    private static final long MAX_BYTES = 25 * 1024 * 1024;
    private static final long MAGIC = 0x46546c67;
    private static final long JSON_CHUNK = 0x4e4f534a;
    private static final long BIN_CHUNK = 0x004e4942;
    private static final String PUBLIC_PATH = "/api/models/";
    private static final Pattern FILE_NAME = Pattern.compile(
            "[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\\.glb");
    private static final MediaType GLB = MediaType.parseMediaType("model/gltf-binary");

    private final StoreSettings settings;
    private final ObjectMapper mapper;

    ModelAssets(StoreSettings settings, ObjectMapper mapper) {
        this.settings = settings;
        this.mapper = mapper;
    }

    @PostMapping("/admin/models")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String, String> upload(@RequestParam MultipartFile file) throws IOException {
        if (file.getSize() > MAX_BYTES) {
            throw new ApiFailure(HttpStatus.PAYLOAD_TOO_LARGE, "MODEL_TOO_LARGE",
                    "GLB 파일은 25MB까지 업로드할 수 있습니다.", null);
        }
        validate(file);
        Path directory = Files.createDirectories(directory());
        String name = UUID.randomUUID() + ".glb";
        Path temp = Files.createTempFile(directory, "upload-", ".part");
        try (var input = file.getInputStream()) {
            Files.copy(input, temp, StandardCopyOption.REPLACE_EXISTING);
            Files.move(temp, directory.resolve(name), StandardCopyOption.ATOMIC_MOVE);
        } finally {
            Files.deleteIfExists(temp);
        }
        return Map.of("url", PUBLIC_PATH + name);
    }

    @GetMapping("/models/{name}")
    ResponseEntity<FileSystemResource> model(@PathVariable String name) {
        if (!FILE_NAME.matcher(name).matches()) throw missing();
        Path file = directory().resolve(name);
        if (!Files.isRegularFile(file)) throw missing();
        return ResponseEntity.ok().contentType(GLB).body(new FileSystemResource(file));
    }

    String uploadedUrl(String url) {
        if (url == null) return null;
        if (!url.startsWith(PUBLIC_PATH)) throw invalid("INVALID_MODEL_URL", "업로드한 GLB 파일 주소를 지정해 주세요.");
        String name = url.substring(PUBLIC_PATH.length());
        if (!FILE_NAME.matcher(name).matches() || !Files.isRegularFile(directory().resolve(name))) {
            throw invalid("INVALID_MODEL_URL", "업로드한 GLB 파일 주소를 지정해 주세요.");
        }
        return url;
    }

    private Path directory() {
        return Path.of(settings.imageDirectory()).resolve("models").toAbsolutePath();
    }

    private void validate(MultipartFile file) {
        try (var data = new DataInputStream(new BufferedInputStream(file.getInputStream()))) {
            long size = file.getSize();
            if (size < 24 || uint(data) != MAGIC || uint(data) != 2 || uint(data) != size) throw malformed();
            long jsonBytes = uint(data);
            if (uint(data) != JSON_CHUNK || jsonBytes < 4 || jsonBytes > size - 20 || jsonBytes % 4 != 0) {
                throw malformed();
            }
            byte[] json = data.readNBytes((int) jsonBytes);
            if (json.length != jsonBytes) throw malformed();
            JsonNode root = mapper.readerFor(JsonNode.class).with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
                    .readValue(json);
            if (root == null || !"2.0".equals(root.path("asset").path("version").asText())) throw malformed();
            requireEmbeddedResources(root.path("buffers"));
            requireEmbeddedResources(root.path("images"));
            JsonNode firstBuffer = root.path("buffers").path(0);
            long expectedBinary = firstBuffer.isObject() && !firstBuffer.has("uri")
                    ? firstBuffer.path("byteLength").asLong(-1) : 0;
            if (expectedBinary < 0 || expectedBinary > size) throw malformed();
            long binaryBytes = readBinaryLength(data, size - 20 - jsonBytes);
            if (binaryBytes < expectedBinary || binaryBytes - expectedBinary > 3) throw malformed();
        } catch (IOException failure) {
            throw malformed();
        }
    }

    private long readBinaryLength(DataInputStream data, long remaining) throws IOException {
        long binaryBytes = 0;
        boolean first = true;
        while (remaining > 0) {
            if (remaining < 8) throw malformed();
            long length = uint(data);
            long type = uint(data);
            if (length > remaining - 8 || length % 4 != 0 || type == JSON_CHUNK) throw malformed();
            if (type == BIN_CHUNK) {
                if (!first) throw malformed();
                binaryBytes = length;
            }
            data.skipNBytes(length);
            remaining -= 8 + length;
            first = false;
        }
        if (data.read() != -1) throw malformed();
        return binaryBytes;
    }

    private void requireEmbeddedResources(JsonNode resources) {
        for (JsonNode resource : resources) {
            JsonNode uri = resource.get("uri");
            if (uri != null && (!uri.isTextual() || !uri.textValue().startsWith("data:"))) {
                throw invalid("GLB_EXTERNAL_RESOURCE", "텍스처와 버퍼를 GLB 파일 안에 포함해 주세요.");
            }
        }
    }

    private static long uint(DataInputStream data) throws IOException {
        return Integer.toUnsignedLong(Integer.reverseBytes(data.readInt()));
    }

    private static ApiFailure malformed() {
        return invalid("INVALID_GLB", "올바른 glTF 2.0 바이너리(.glb) 파일을 올려 주세요.");
    }
}
