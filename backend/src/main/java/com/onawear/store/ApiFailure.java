package com.onawear.store;

import java.util.Map;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

final class ApiFailure extends RuntimeException {
    final HttpStatus status;
    final String code;
    final Object details;

    ApiFailure(HttpStatus status, String code, String message, Object details) {
        super(message);
        this.status = status;
        this.code = code;
        this.details = details;
    }

    static ApiFailure invalid(String code, String message) {
        return new ApiFailure(HttpStatus.BAD_REQUEST, code, message, null);
    }

    static ApiFailure conflict(String code, String message) {
        return conflict(code, message, null);
    }

    static ApiFailure conflict(String code, String message, Object details) {
        return new ApiFailure(HttpStatus.CONFLICT, code, message, details);
    }

    static ApiFailure missing() {
        return new ApiFailure(HttpStatus.NOT_FOUND, "NOT_FOUND", "대상을 찾을 수 없습니다.", null);
    }

    static ApiFailure unauthorized() {
        return new ApiFailure(HttpStatus.UNAUTHORIZED, "AUTH_REQUIRED", "인증 정보를 확인해 주세요.", null);
    }

    static ApiFailure unavailable(String code, String message) {
        return new ApiFailure(HttpStatus.SERVICE_UNAVAILABLE, code, message, null);
    }

    static ApiFailure tooManyRequests(String message) {
        return new ApiFailure(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED", message, null);
    }

    static String required(String value, int max, String field) {
        String trimmed = value == null ? "" : value.trim();
        if (trimmed.isEmpty() || trimmed.length() > max) {
            throw invalid("INVALID_FIELD", field + " 값을 확인해 주세요.");
        }
        return trimmed;
    }

    static String optional(String value, int max, String field) {
        String trimmed = value == null ? "" : value.trim();
        if (trimmed.length() > max) throw invalid("INVALID_FIELD", field + " 값을 확인해 주세요.");
        return trimmed;
    }

    static int positiveQuantity(int quantity) {
        if (quantity < 1 || quantity > 99) throw invalid("INVALID_QUANTITY", "수량은 1~99 사이여야 합니다.");
        return quantity;
    }
}

@RestControllerAdvice
class ApiAdvice {
    record ErrorBody(String code, String message, Object details) {}

    @ExceptionHandler(ApiFailure.class)
    ResponseEntity<ErrorBody> failure(ApiFailure failure) {
        return ResponseEntity.status(failure.status)
                .body(new ErrorBody(failure.code, failure.getMessage(), failure.details));
    }

    @ExceptionHandler(DuplicateKeyException.class)
    ResponseEntity<ErrorBody> duplicate() {
        return failure(ApiFailure.conflict("DUPLICATE", "중복된 값이 있습니다."));
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class})
    ResponseEntity<ErrorBody> invalid() {
        return failure(ApiFailure.invalid("INVALID_REQUEST", "요청 형식을 확인해 주세요."));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ErrorBody> validation(MethodArgumentNotValidException error) {
        var fields = error.getFieldErrors().stream()
                .map(issue -> Map.of("field", issue.getField(), "message", String.valueOf(issue.getDefaultMessage())))
                .toList();
        return failure(new ApiFailure(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "입력값을 확인해 주세요.", fields));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    ResponseEntity<ErrorBody> uploadTooLarge(HttpServletRequest request) {
        boolean model = "/api/admin/models".equals(request.getServletPath());
        return failure(new ApiFailure(HttpStatus.PAYLOAD_TOO_LARGE, model ? "MODEL_TOO_LARGE" : "IMAGE_TOO_LARGE",
                model ? "GLB 파일은 25MB까지 업로드할 수 있습니다." : "이미지는 5MB까지 업로드할 수 있습니다.", null));
    }
}
