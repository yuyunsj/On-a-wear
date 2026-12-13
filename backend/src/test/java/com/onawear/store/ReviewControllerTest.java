package com.onawear.store;

import static com.onawear.store.Models.*;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.HashSet;
import java.util.List;

import jakarta.servlet.http.HttpServletRequest;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.mongodb.MongoTransactionManager;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.http.HttpStatus;

class ReviewControllerTest {
    private MongoTemplate mongo;
    private Store store;
    private ReviewController reviews;
    private HttpServletRequest request;

    @BeforeEach
    void setUp() {
        mongo = mock(MongoTemplate.class);
        store = new Store(mongo, mock(MongoTransactionManager.class));
        reviews = new ReviewController(store, mock(StoreSettings.class));
        request = mock(HttpServletRequest.class);
        when(request.getAttribute(StoreIdentity.SESSION_KEY)).thenReturn(new StoreIdentity("customer-1", "CUSTOMER", 1));
    }

    @Test
    void onlyDeliveredOrdersCanBeReviewedAndDuplicateLineConflicts() {
        Order order = order("PAID");
        when(mongo.findById(order.id, Order.class)).thenReturn(order);
        ReviewController.ReviewInput input = validInput(order.lines.getFirst().id);

        ApiFailure notDelivered = assertThrows(ApiFailure.class, () -> reviews.create(order.id, input, request));
        assertEquals("REVIEW_NOT_ELIGIBLE", notDelivered.code);
        assertEquals(HttpStatus.CONFLICT, notDelivered.status);

        order.status = "DELIVERED";
        Review duplicate = new Review();
        when(mongo.findOne(any(Query.class), eq(Review.class))).thenReturn(duplicate);
        ApiFailure alreadyExists = assertThrows(ApiFailure.class, () -> reviews.create(order.id, input, request));
        assertEquals("REVIEW_ALREADY_EXISTS", alreadyExists.code);
        assertEquals(HttpStatus.CONFLICT, alreadyExists.status);
    }

    @Test
    void validatesRatingFitContentImagesAndMeasurements() {
        Order order = order("DELIVERED");
        when(mongo.findById(order.id, Order.class)).thenReturn(order);
        when(mongo.findById("customer-1", Customer.class)).thenReturn(customer());
        when(mongo.findOne(any(Query.class), eq(Review.class))).thenReturn(null);

        assertCode(new ReviewController.ReviewInput(order.lines.getFirst().id, 0, "TRUE_TO_SIZE", null, null,
                "long enough review", List.of()), "INVALID_RATING");
        assertCode(new ReviewController.ReviewInput(order.lines.getFirst().id, 5, "UNKNOWN", null, null,
                "long enough review", List.of()), "INVALID_FIT");
        assertCode(new ReviewController.ReviewInput(order.lines.getFirst().id, 5, "LARGE", null, null,
                "short", List.of()), "INVALID_REVIEW_CONTENT");
        assertCode(new ReviewController.ReviewInput(order.lines.getFirst().id, 5, "LARGE", 99, null,
                "long enough review", List.of()), "INVALID_HEIGHT");
        assertCode(new ReviewController.ReviewInput(order.lines.getFirst().id, 5, "LARGE", null, 24,
                "long enough review", List.of()), "INVALID_WEIGHT");
        assertCode(new ReviewController.ReviewInput(order.lines.getFirst().id, 5, "LARGE", null, null,
                "long enough review", List.of("/api/images/00000000-0000-0000-0000-000000000000.jpg",
                        "/api/images/00000000-0000-0000-0000-000000000001.jpg",
                        "/api/images/00000000-0000-0000-0000-000000000002.jpg",
                        "/api/images/00000000-0000-0000-0000-000000000003.jpg",
                        "/api/images/00000000-0000-0000-0000-000000000004.jpg",
                        "/api/images/00000000-0000-0000-0000-000000000005.jpg")), "TOO_MANY_IMAGES");
    }

    @Test
    void calculatesSummaryAndFitDistribution() {
        Review first = review(5, "SMALL", true);
        Review second = review(3, "TRUE_TO_SIZE", false);
        Review third = review(4, "LARGE", true);
        when(mongo.find(any(Query.class), eq(Review.class))).thenReturn(List.of(first, second, third));

        ReviewController.Summary summary = reviews.summary("product-1");

        assertEquals(4.0, summary.averageRating());
        assertEquals(3, summary.totalCount());
        assertEquals(2, summary.photoCount());
        assertEquals(1, summary.fitDistribution().small());
        assertEquals(1, summary.fitDistribution().trueToSize());
        assertEquals(1, summary.fitDistribution().large());
        assertEquals(2, summary.recentPhotos().size());
    }

    @Test
    void helpfulToggleIncrementsAndDecrements() {
        Review review = review(5, "TRUE_TO_SIZE", false);
        when(mongo.findById(review.id, Review.class)).thenReturn(review);

        ReviewController.Helpful added = reviews.helpful(review.id, request);
        assertTrue(added.helpful());
        assertEquals(1, added.helpfulCount());
        verify(mongo).save(review);

        ReviewController.Helpful removed = reviews.helpful(review.id, request);
        assertFalse(removed.helpful());
        assertEquals(0, removed.helpfulCount());
    }

    @Test
    void masksNamesWithoutExposingTheFullValue() {
        assertEquals("홍*동", ReviewController.maskName("홍길동"));
        assertEquals("홍*", ReviewController.maskName("홍길"));
        assertEquals("*", ReviewController.maskName("홍"));
    }

    private void assertCode(ReviewController.ReviewInput input, String code) {
        ApiFailure failure = assertThrows(ApiFailure.class, () -> reviews.create("order-1", input, request));
        assertEquals(code, failure.code);
    }

    private static ReviewController.ReviewInput validInput(String lineId) {
        return new ReviewController.ReviewInput(lineId, 5, "TRUE_TO_SIZE", 170, 65,
                "배송도 빠르고 핏이 좋아요", List.of());
    }

    private static Customer customer() {
        Customer customer = new Customer();
        customer.id = "customer-1";
        customer.name = "홍길동";
        return customer;
    }

    private static Order order(String status) {
        Order order = new Order();
        order.id = "order-1";
        order.customerId = "customer-1";
        order.status = status;
        OrderLine line = new OrderLine();
        line.id = "line-1";
        line.productId = "product-1";
        line.color = "블랙";
        line.size = "M";
        order.lines = List.of(line);
        return order;
    }

    private static Review review(int rating, String fit, boolean photos) {
        Review review = new Review();
        review.productId = "product-1";
        review.authorName = "홍길동";
        review.rating = rating;
        review.fit = fit;
        review.content = "상품이 만족스럽습니다";
        review.hasPhotos = photos;
        review.images = photos ? List.of("/api/images/00000000-0000-0000-0000-000000000000.jpg") : List.of();
        review.helpfulUserIds = new HashSet<>();
        review.createdAt = Instant.now();
        return review;
    }
}
