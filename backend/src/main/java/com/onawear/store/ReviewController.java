package com.onawear.store;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import static com.onawear.store.ApiFailure.*;
import static com.onawear.store.Models.*;

@RestController
@RequestMapping("/api")
class ReviewController {
    private static final Set<String> FITS = Set.of("SMALL", "TRUE_TO_SIZE", "LARGE");
    private final Store store;
    private final StoreSettings settings;

    ReviewController(Store store, StoreSettings settings) {
        this.store = store;
        this.settings = settings;
    }

    record FitDistribution(long small, long trueToSize, long large) {}
    record RecentPhoto(String reviewId, String url, String authorName, String optionColor, String optionSize,
                       int rating, String fit, Integer heightCm, Integer weightKg, String content) {}
    record Summary(double averageRating, long totalCount, long photoCount, FitDistribution fitDistribution,
                   List<RecentPhoto> recentPhotos) {}
    record ReviewView(String id, String productId, String orderId, String orderLineId, String authorName,
                      String optionColor, String optionSize, int rating, String fit, Integer heightCm,
                      Integer weightKg, String content, List<String> images, boolean hasPhotos, int helpfulCount,
                      boolean helpfulByMe, Instant createdAt, Instant updatedAt) {}
    record ReviewPage(List<ReviewView> items, long total, int page, int pageSize) {}
    record ReviewInput(String orderLineId, Integer rating, String fit, Integer heightCm, Integer weightKg,
                       String content, List<String> images) {}
    record ReviewPatch(Integer rating, String fit, Integer heightCm, Integer weightKg, String content,
                       List<String> images) {}
    record Helpful(boolean helpful, int helpfulCount) {}

    @GetMapping("/products/{id}/reviews/summary")
    Summary summary(@PathVariable String id) {
        List<Review> reviews = store.list(Review.class, Criteria.where("productId").is(id));
        long photoCount = reviews.stream().filter(review -> review.hasPhotos).count();
        long small = reviews.stream().filter(review -> "SMALL".equals(review.fit)).count();
        long trueToSize = reviews.stream().filter(review -> "TRUE_TO_SIZE".equals(review.fit)).count();
        long large = reviews.stream().filter(review -> "LARGE".equals(review.fit)).count();
        double average = reviews.isEmpty() ? 0 : reviews.stream().mapToInt(review -> review.rating).average().orElse(0);
        Query recentQuery = Query.query(Criteria.where("productId").is(id).and("hasPhotos").is(true))
                .with(Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("_id"))).limit(12);
        List<RecentPhoto> recent = new ArrayList<>();
        for (Review review : store.mongo.find(recentQuery, Review.class)) {
            for (String image : review.images) {
                recent.add(new RecentPhoto(review.id, image, maskName(review.authorName), review.optionColor,
                        review.optionSize, review.rating, review.fit, review.heightCm, review.weightKg, review.content));
                if (recent.size() == 12) break;
            }
            if (recent.size() == 12) break;
        }
        return new Summary(average, reviews.size(), photoCount, new FitDistribution(small, trueToSize, large), recent);
    }

    @GetMapping("/products/{id}/reviews")
    ReviewPage reviews(@PathVariable String id, @RequestParam(defaultValue = "false") boolean photoOnly,
                       @RequestParam(required = false) String color, @RequestParam(required = false) String size,
                       @RequestParam(defaultValue = "newest") String sort, @RequestParam(defaultValue = "1") int page,
                       @RequestParam(defaultValue = "10") int pageSize, HttpServletRequest request) {
        if (page < 1 || page > 100_000 || pageSize < 1 || pageSize > 50) {
            throw invalid("INVALID_PAGE", "페이지 값을 확인해 주세요.");
        }
        Criteria criteria = Criteria.where("productId").is(id);
        if (photoOnly) criteria.and("hasPhotos").is(true);
        if (color != null) criteria.and("optionColor").is(color);
        if (size != null) criteria.and("optionSize").is(size);
        Sort ordering = switch (sort) {
            case "newest" -> Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("_id"));
            case "helpful" -> Sort.by(Sort.Order.desc("helpfulCount"), Sort.Order.desc("createdAt"), Sort.Order.asc("_id"));
            case "rating-desc" -> Sort.by(Sort.Order.desc("rating"), Sort.Order.desc("createdAt"), Sort.Order.asc("_id"));
            default -> throw invalid("INVALID_SORT", "정렬 기준을 확인해 주세요.");
        };
        Query query = Query.query(criteria).with(ordering).skip((long) (page - 1) * pageSize).limit(pageSize);
        long total = store.mongo.count(Query.query(criteria), Review.class);
        String actor = optionalActor(request);
        List<ReviewView> items = store.mongo.find(query, Review.class).stream()
                .map(review -> view(review, actor)).toList();
        return new ReviewPage(items, total, page, pageSize);
    }

    @PostMapping("/me/review-images")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String, String> upload(@RequestParam MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) throw invalid("INVALID_IMAGE", "이미지 파일을 올려 주세요.");
        if (file.getSize() > 5 * 1024 * 1024) {
            throw new ApiFailure(HttpStatus.PAYLOAD_TOO_LARGE, "IMAGE_TOO_LARGE", "이미지는 5MB까지 업로드할 수 있습니다.", null);
        }
        String extension;
        byte[] header;
        try (var input = file.getInputStream()) {
            header = input.readNBytes(12);
        } catch (IOException failure) {
            throw invalid("INVALID_IMAGE", "이미지 파일을 읽을 수 없습니다.");
        }
        if (startsWith(header, new byte[] {(byte) 0xff, (byte) 0xd8, (byte) 0xff})) extension = "jpg";
        else if (startsWith(header, new byte[] {(byte) 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a})) extension = "png";
        else if (header.length >= 12 && header[0] == 'R' && header[1] == 'I' && header[2] == 'F' && header[3] == 'F'
                && header[8] == 'W' && header[9] == 'E' && header[10] == 'B' && header[11] == 'P') extension = "webp";
        else throw invalid("INVALID_IMAGE", "JPEG, PNG 또는 WebP 이미지를 올려 주세요.");
        String name = UUID.randomUUID() + "." + extension;
        Path directory = Files.createDirectories(Path.of(settings.imageDirectory()).toAbsolutePath());
        try (var input = file.getInputStream()) {
            Files.copy(input, directory.resolve(name));
        }
        return Map.of("url", "/api/images/" + name);
    }

    @GetMapping("/me/reviews")
    List<ReviewView> myReviews(HttpServletRequest request) {
        String actor = AuthController.actor(request);
        Query query = Query.query(Criteria.where("customerId").is(actor))
                .with(Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("_id")));
        return store.mongo.find(query, Review.class).stream().map(review -> view(review, actor)).toList();
    }

    @PostMapping("/me/orders/{orderId}/reviews")
    @ResponseStatus(HttpStatus.CREATED)
    ReviewView create(@PathVariable String orderId, @RequestBody ReviewInput input, HttpServletRequest request) {
        String actor = AuthController.actor(request);
        validateCreate(input);
        Order order = store.require(Order.class, orderId);
        if (!actor.equals(order.customerId)) throw missing();
        if (!"DELIVERED".equals(order.status)) throw conflict("REVIEW_NOT_ELIGIBLE", "배송 완료 후 리뷰를 작성할 수 있습니다.");
        OrderLine line = order.lines.stream().filter(item -> item.id.equals(input.orderLineId())).findFirst()
                .orElseThrow(ApiFailure::missing);
        if (store.first(Review.class, Criteria.where("orderId").is(orderId).and("orderLineId").is(input.orderLineId())) != null) {
            throw conflict("REVIEW_ALREADY_EXISTS", "이미 리뷰를 작성한 주문 상품입니다.");
        }
        Review review = new Review();
        review.productId = line.productId;
        review.orderId = orderId;
        review.orderLineId = line.id;
        review.customerId = actor;
        Customer customer = store.require(Customer.class, actor);
        review.authorName = customer.name;
        review.optionColor = line.color;
        review.optionSize = line.size;
        apply(review, input.rating(), input.fit(), input.heightCm(), input.weightKg(), input.content(), input.images());
        try {
            store.insert(review);
        } catch (DuplicateKeyException duplicate) {
            throw conflict("REVIEW_ALREADY_EXISTS", "이미 리뷰를 작성한 주문 상품입니다.");
        }
        return view(review, actor);
    }

    @PatchMapping("/me/reviews/{id}")
    ReviewView update(@PathVariable String id, @RequestBody ReviewPatch input, HttpServletRequest request) {
        String actor = AuthController.actor(request);
        Review review = store.require(Review.class, id);
        if (!actor.equals(review.customerId)) throw missing();
        int rating = input.rating() == null ? review.rating : input.rating();
        String fit = input.fit() == null ? review.fit : input.fit();
        Integer height = input.heightCm();
        Integer weight = input.weightKg();
        String content = input.content() == null ? review.content : input.content();
        List<String> images = input.images() == null ? review.images : input.images();
        validateValues(rating, fit, height, weight, content, images);
        apply(review, rating, fit, height, weight, content, images);
        review.updatedAt = Instant.now();
        store.save(review);
        return view(review, actor);
    }

    @DeleteMapping("/me/reviews/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable String id, HttpServletRequest request) {
        String actor = AuthController.actor(request);
        Review review = store.require(Review.class, id);
        if (!actor.equals(review.customerId)) throw missing();
        store.mongo.remove(review);
    }

    @PostMapping("/reviews/{id}/helpful")
    Helpful helpful(@PathVariable String id, HttpServletRequest request) {
        String actor = AuthController.actor(request);
        Review review = store.require(Review.class, id);
        boolean helpful;
        if (review.helpfulUserIds == null) review.helpfulUserIds = new HashSet<>();
        if (review.helpfulUserIds.remove(actor)) helpful = false;
        else { review.helpfulUserIds.add(actor); helpful = true; }
        review.helpfulCount = review.helpfulUserIds.size();
        store.save(review);
        return new Helpful(helpful, review.helpfulCount);
    }

    static String maskName(String name) {
        if (name == null || name.isBlank()) return "";
        String value = name.trim();
        if (value.length() == 1) return "*";
        return value.substring(0, 1) + "*" + (value.length() > 2 ? value.substring(value.length() - 1) : "");
    }

    private void validateCreate(ReviewInput input) {
        if (input == null || input.orderLineId() == null || input.orderLineId().isBlank()) {
            throw invalid("INVALID_ORDER_LINE", "주문 상품을 확인해 주세요.");
        }
        validateValues(input.rating(), input.fit(), input.heightCm(), input.weightKg(), input.content(), input.images());
    }

    private void validateValues(Integer rating, String fit, Integer height, Integer weight, String content, List<String> images) {
        if (rating == null || rating < 1 || rating > 5) throw invalid("INVALID_RATING", "평점은 1~5점이어야 합니다.");
        if (fit == null || !FITS.contains(fit)) throw invalid("INVALID_FIT", "착용감 정보를 확인해 주세요.");
        String trimmed = content == null ? "" : content.trim();
        if (trimmed.length() < 10 || trimmed.length() > 1000) throw invalid("INVALID_REVIEW_CONTENT", "리뷰는 10~1000자로 입력해 주세요.");
        if (height != null && (height < 100 || height > 250)) throw invalid("INVALID_HEIGHT", "키는 100~250cm 사이여야 합니다.");
        if (weight != null && (weight < 25 || weight > 250)) throw invalid("INVALID_WEIGHT", "몸무게는 25~250kg 사이여야 합니다.");
        validateImages(images);
    }

    private void validateImages(List<String> images) {
        if (images == null) return;
        if (images.size() > 5) throw invalid("TOO_MANY_IMAGES", "사진은 최대 5장까지 등록할 수 있습니다.");
        for (String image : images) {
            if (image == null || !image.matches("/api/images/[a-f0-9-]{36}\\.(jpg|png|webp)")) {
                throw invalid("INVALID_REVIEW_IMAGE", "리뷰 사진 주소를 확인해 주세요.");
            }
        }
    }

    private void apply(Review review, int rating, String fit, Integer height, Integer weight, String content,
                       List<String> images) {
        review.rating = rating;
        review.fit = fit;
        review.heightCm = height;
        review.weightKg = weight;
        review.content = content.trim();
        review.images = images == null ? List.of() : List.copyOf(images);
        review.hasPhotos = !review.images.isEmpty();
    }

    private ReviewView view(Review review, String actor) {
        Set<String> users = review.helpfulUserIds == null ? Set.of() : review.helpfulUserIds;
        return new ReviewView(review.id, review.productId, review.orderId, review.orderLineId, maskName(review.authorName),
                review.optionColor, review.optionSize, review.rating, review.fit, review.heightCm, review.weightKg,
                review.content, review.images == null ? List.of() : review.images, review.hasPhotos,
                review.helpfulCount, actor != null && users.contains(actor), review.createdAt, review.updatedAt);
    }

    private String optionalActor(HttpServletRequest request) {
        StoreIdentity identity = AuthController.identity(request);
        return identity == null || !"CUSTOMER".equals(identity.role()) ? null : identity.id();
    }

    private boolean startsWith(byte[] value, byte[] prefix) {
        if (value.length < prefix.length) return false;
        for (int i = 0; i < prefix.length; i++) if (value[i] != prefix[i]) return false;
        return true;
    }
}
