package com.onawear.store;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.FieldType;
import org.springframework.data.mongodb.core.mapping.MongoId;

final class Models {
    private Models() {}

    abstract static class Entity {
        @MongoId(FieldType.STRING) public String id = UUID.randomUUID().toString();
        public Instant createdAt = Instant.now();
    }

    @Document("users")
    static class Customer extends Entity {
        public String email;
        public String name;
        public String phone = "";
        public String passwordHash;
        public Instant termsAcceptedAt;
        public boolean active = true;
        public int sessionVersion;
        public long commerceRevision;
    }

    @Document("admin_accounts")
    static class Admin extends Entity {
        public String email;
        public String passwordHash;
        public String totpSecret;
        public long lastTotpStep = -1;
        public boolean active = true;
        public int sessionVersion;
    }

    @Document("password_reset_tokens")
    static class ResetToken extends Entity {
        public String customerId;
        public String tokenHash;
        public int sessionVersion;
        public Instant expiresAt;
        public Instant usedAt;
    }

    @Document("categories")
    static class Category extends Entity {
        public String name;
    }

    @Document("campaigns")
    static class Campaign extends Entity {
        public String name;
        public String image;
        public List<String> productIds = List.of();
        public Instant startsAt;
        public Instant endsAt;
        public boolean published;
    }

    record Measurement(String size, Map<String, Double> dimensions) {}
    record ProductImage(String url, String wornSize) {}

    @Document("products")
    static class Product extends Entity {
        public String code;
        public String name;
        public String categoryId;
        public String brand;
        public List<String> keywords = List.of();
        public long price;
        public Long originalPrice;
        public String modelUrl;
        public List<ProductImage> images = List.of();
        public String description;
        public String material;
        public String care;
        public String shippingInfo;
        public String measurementMethod;
        public List<Measurement> measurements = List.of();
        public boolean published;
        public Instant updatedAt = Instant.now();
        public long version;
    }

    @Document("product_options")
    static class Option extends Entity {
        public String productId;
        public String code;
        public String color;
        public String size;
        public boolean active = true;
        public int stock;
        public int reserved;
        public long version;
        public long restockRevision;

        @JsonProperty("available")
        public int available() {
            return active ? stock - reserved : 0;
        }
    }

    @Document("inventory_movements")
    static class StockMovement extends Entity {
        public String optionId;
        public String type;
        public String subjectId;
        public String actorId;
        public String reason;
        public int stockDelta;
        public int reservedDelta;
        public int stockAfter;
        public int reservedAfter;
    }

    @Document("stock_reservations")
    static class Reservation extends Entity {
        public String optionId;
        public String ownerId;
        public String ownerType;
        public int quantity;
        public String status = "ACTIVE";
    }

    @Document("restock_alerts")
    static class RestockAlert extends Entity {
        public String customerId;
        public String optionId;
        public boolean queued;
    }

    static class CartLine {
        public String id = UUID.randomUUID().toString();
        public int quantity;
        public boolean selected = true;
        public long addedPrice;
    }

    @Document("carts")
    static class Cart extends Entity {
        public Map<String, CartLine> lines = new LinkedHashMap<>();
        public String mergedInto;
        public String activeCheckoutId;
        public String activePaymentAttemptId;
    }

    record Destination(String recipient, String phone, String postcode, String address, String detail, String memo) {}

    record PurchaseLine(String cartLineId, String productId, String optionId, String name, String color,
                        String size, int quantity, long unitPrice) {
        long amount() {
            return quantity * unitPrice;
        }
    }

    @Document("checkouts")
    static class Checkout extends Entity {
        public String customerId;
        public String buyerName;
        public String buyerEmail;
        public String buyerPhone;
        public Destination destination;
        public List<PurchaseLine> lines = List.of();
        public long itemsTotal;
        public long shippingFee;
        public long total;
        public int quoteVersion;
        public Instant expiresAt;
        public String attemptId;
        public String orderId;
    }

    @Document("payment_attempts")
    static class Payment extends Entity {
        public String checkoutId;
        public String customerId;
        public String provider;
        public long amount;
        public String currency = "KRW";
        public String status = "PENDING";
        public String transactionId;
        public Instant expiresAt;
        public Instant resolvedAt;
    }

    static class OrderLine {
        public String id = UUID.randomUUID().toString();
        public String originalLineId;
        public String sourceRequestId;
        public String productId;
        public String optionId;
        public String name;
        public String color;
        public String size;
        public int quantity;
        public long unitPrice;
        public int inRequest;
        public int cancelled;
        public int returned;
        public int exchanged;

        int remaining() {
            return quantity - inRequest - cancelled - returned - exchanged;
        }
    }

    static class Shipment {
        public String carrier;
        public String trackingNumber;
        public Instant shippedAt;
        public Instant deliveredAt;
    }

    @Document("orders")
    static class Order extends Entity {
        public String checkoutId;
        public String paymentId;
        public String customerId;
        public String buyerName;
        public String buyerEmail;
        public String buyerPhone;
        public Destination destination;
        public List<OrderLine> lines = new ArrayList<>();
        public long total;
        public long shippingFee;
        public long refunded;
        public long refundReserved;
        public String shippingRefundRequestId;
        public String status = "PAID";
        public int pendingCancellations;
        public String activeCancellationRefundId;
        public Shipment shipment = new Shipment();
    }

    static class RequestLine {
        public String orderLineId;
        public int quantity;
        public int approvedQuantity;
        public int resellable;
        public String replacementOptionId;
    }

    @Document("order_requests")
    static class OrderRequest extends Entity {
        public String orderId;
        public String customerId;
        public String type;
        public String status = "SUBMITTED";
        public List<RequestLine> lines = new ArrayList<>();
        public String reason;
        public String description;
        public String publicMessage = "";
        public String internalMemo = "";
        public Destination pickup;
        public Shipment collection = new Shipment();
        public Shipment replacement = new Shipment();
        public Shipment sendBack = new Shipment();
        public long itemAmount;
        public long shippingRefund;
        public long deduction;
        public long refundAmount;
        public String refundId;
        public boolean waiveReturnFee;
        public long version;
        public Instant updatedAt = Instant.now();
    }

    @Document("refunds")
    static class Refund extends Entity {
        public String requestId;
        public String orderId;
        public String paymentId;
        public String transactionId;
        public long amount;
        public String currency = "KRW";
        public String status = "PENDING";
        public int attempt;
        public Instant updatedAt = Instant.now();
    }

    @Document("audit_events")
    static class Audit extends Entity {
        public String aggregate;
        public String subjectId;
        public String actorId;
        public String fromState;
        public String toState;
        public String reason;
        public String publicMessage;
    }

    @Document("jobs")
    static class Job extends Entity {
        public String type;
        public String subjectId;
        public String recipient;
        public String title;
        public String message;
        public String status = "READY";
        public Instant nextRun = Instant.now();
        public Instant leaseUntil;
        public String leaseId;
        public int attempts;
        public String lastError;
        public int referenceVersion;
    }

    @Document("reviews")
    static final class Review extends Entity {
        public String productId;
        public String orderId;
        public String orderLineId;
        public String customerId;
        public String authorName;
        public String optionColor;
        public String optionSize;
        public int rating;
        public String fit;
        public Integer heightCm;
        public Integer weightKg;
        public String content;
        public List<String> images = List.of();
        public boolean hasPhotos;
        public Set<String> helpfulUserIds = new java.util.HashSet<>();
        public int helpfulCount;
        public Instant updatedAt = Instant.now();
    }

    @Document("addresses")
    static final class Address extends Entity {
        public String customerId;
        public String label;
        public String recipient;
        public String phone;
        public String postalCode;
        public String address1;
        public String address2;
        public boolean isDefault;
        public Instant updatedAt = Instant.now();
    }

    @Document("demo_transactions")
    static class DemoTransaction extends Entity {
        public String subjectId;
        public String paymentId;
        public long amount;
        public String currency = "KRW";
        public String status = "PENDING";
    }
}
