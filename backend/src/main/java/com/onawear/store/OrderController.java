package com.onawear.store;

import java.time.Instant;
import java.util.List;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.*;

import static com.onawear.store.ApiFailure.*;
import static com.onawear.store.Models.*;

@RestController
@RequestMapping("/api")
class OrderController {
    private final Orders orders;
    private final Store store;

    OrderController(Orders orders, Store store) {
        this.orders = orders;
        this.store = store;
    }

    record Tracking(String carrier, String trackingNumber) {}
    record OrderAction(String action) {}
    record OrderSummary(String id, Instant createdAt, String representativeProduct, long total, long refunded,
                        String status, int pendingRequests, String latestRequestStatus) {}
    record OrderDetail(String id, Instant createdAt, List<OrderLine> lines, long total, long shippingFee, long refunded,
                       String status, Destination destination, Shipment shipment, int pendingCancellations,
                       List<RequestSummary> requests) {}
    record RequestSummary(String id, String type, String status, Instant createdAt, Shipment replacement, long refundAmount) {}
    record AdminOrderDetail(Order order, List<RequestSummary> requests, List<Audit> history) {}

    @GetMapping("/me/orders")
    CatalogController.Page<OrderSummary> myOrders(@RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "24") int pageSize, HttpServletRequest request) {
        return list(Criteria.where("customerId").is(AuthController.actor(request)), page, pageSize);
    }

    @GetMapping("/me/orders/{id}")
    OrderDetail myOrder(@PathVariable String id, HttpServletRequest request) {
        Order order = orders.owned(id, AuthController.actor(request));
        return new OrderDetail(order.id, order.createdAt, order.lines, order.total, order.shippingFee, order.refunded,
                order.status, order.destination, order.shipment, order.pendingCancellations, summaries(order.id));
    }

    @GetMapping("/admin/orders")
    CatalogController.Page<OrderSummary> adminOrders(@RequestParam(required = false) String orderId,
            @RequestParam(required = false) String status, @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to, @RequestParam(required = false) Boolean held,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "24") int pageSize) {
        Criteria criteria = new Criteria();
        if (orderId != null) criteria.and("_id").is(orderId);
        if (status != null) criteria.and("status").is(status);
        if (from != null || to != null) dateRange(criteria.and("createdAt"), from, to);
        if (held != null) {
            if (held) criteria.and("pendingCancellations").gt(0);
            else criteria.and("pendingCancellations").is(0);
        }
        return list(criteria, page, pageSize);
    }

    @GetMapping("/admin/orders/{id}")
    AdminOrderDetail adminOrder(@PathVariable String id) {
        return new AdminOrderDetail(store.require(Order.class, id), summaries(id), orders.history(id));
    }

    @PatchMapping("/admin/orders/{id}/shipment")
    AdminOrderDetail updateShipment(@PathVariable String id, @RequestBody Tracking input, HttpServletRequest request) {
        orders.saveTracking(id, input, AuthController.actor(request));
        return adminOrder(id);
    }

    @PostMapping("/admin/orders/{id}/actions")
    AdminOrderDetail action(@PathVariable String id, @RequestBody OrderAction input, HttpServletRequest request) {
        orders.action(id, required(input.action(), 40, "동작"), AuthController.actor(request));
        return adminOrder(id);
    }

    private CatalogController.Page<OrderSummary> list(Criteria criteria, int page, int pageSize) {
        CatalogController.validatePage(page, pageSize);
        Query query = Query.query(criteria);
        long total = store.mongo.count(query, Order.class);
        List<OrderSummary> results = store.mongo.find(query.with(newest()).skip((long) (page - 1) * pageSize)
                .limit(pageSize), Order.class).stream().map(order -> {
            List<RequestSummary> requests = summaries(order.id);
            int pending = (int) requests.stream().filter(item -> !item.status().equals("COMPLETED")
                    && !item.status().equals("REJECTED")).count();
            return new OrderSummary(order.id, order.createdAt, order.lines.getFirst().name, order.total, order.refunded,
                    order.status, pending, requests.isEmpty() ? null : requests.getFirst().status());
        }).toList();
        return new CatalogController.Page<>(results, page, pageSize, total);
    }

    private List<RequestSummary> summaries(String orderId) {
        return store.mongo.find(Query.query(Criteria.where("orderId").is(orderId)).with(newest()), OrderRequest.class)
                .stream().map(request -> new RequestSummary(request.id, request.type, request.status, request.createdAt,
                        request.replacement, request.status.equals("COMPLETED") ? request.refundAmount : 0)).toList();
    }

    static Sort newest() {
        return Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("_id"));
    }

    static void dateRange(Criteria created, Instant from, Instant to) {
        if (from != null && to != null && to.isBefore(from)) throw invalid("INVALID_PERIOD", "조회 기간을 확인해 주세요.");
        if (from != null) created.gte(from);
        if (to != null) created.lte(to);
    }
}

@Service
class Orders {
    private final Store store;
    private final StoreSettings settings;

    Orders(Store store, StoreSettings settings) {
        this.store = store;
        this.settings = settings;
    }

    Order owned(String orderId, String customerId) {
        Order order = store.require(Order.class, orderId);
        if (!order.customerId.equals(customerId)) throw missing();
        return order;
    }

    OrderLine line(Order order, String id) {
        return order.lines.stream().filter(line -> line.id.equals(id)).findFirst().orElseThrow(ApiFailure::missing);
    }

    List<Audit> history(String id) {
        return store.mongo.find(Query.query(Criteria.where("subjectId").is(id))
                .with(Sort.by("createdAt", "_id")), Audit.class);
    }

    void saveTracking(String id, OrderController.Tracking input, String actor) {
        store.atomic(() -> {
            Order order = store.require(Order.class, id);
            if (!order.status.equals("PAID") && !order.status.equals("PREPARING")) {
                throw conflict("SHIPMENT_LOCKED", "현재 상태에서는 운송장을 변경할 수 없습니다.");
            }
            tracking(order.shipment, input);
            store.save(order);
            store.audit("ORDER", id, actor, order.status, order.status, "운송장 등록", "");
            return null;
        });
    }

    void action(String id, String action, String actor) {
        store.atomic(() -> {
            Order order = store.require(Order.class, id);
            String before = order.status;
            switch (action) {
                case "prepare" -> {
                    if (before.equals("PREPARING")) return null;
                    expect(order, "PAID");
                    order.status = "PREPARING";
                }
                case "ship" -> {
                    if (before.equals("SHIPPED")) return null;
                    expect(order, "PREPARING");
                    if (order.pendingCancellations > 0) {
                        throw conflict("SHIPMENT_HELD", "취소 처리 완료 후 출고할 수 있습니다.");
                    }
                    if (order.shipment.trackingNumber == null) throw invalid("TRACKING_REQUIRED", "운송장을 먼저 저장해 주세요.");
                    if (order.lines.stream().noneMatch(line -> line.sourceRequestId == null && line.quantity > line.cancelled)) {
                        throw conflict("NO_SHIPPABLE_ITEMS", "출고할 수 있는 품목이 없습니다.");
                    }
                    order.status = "SHIPPED";
                    order.shipment.shippedAt = Instant.now();
                    store.email("order-shipped:" + id, id, order.buyerEmail, "배송 시작",
                            "주문번호 " + id + "\n" + order.shipment.carrier + " " + order.shipment.trackingNumber + "\n"
                                    + settings.publicUrl() + "/mypage/orders/" + id);
                }
                case "complete-delivery" -> {
                    if (before.equals("DELIVERED")) return null;
                    expect(order, "SHIPPED");
                    order.status = "DELIVERED";
                    order.shipment.deliveredAt = Instant.now();
                }
                default -> throw invalid("INVALID_ACTION", "주문 처리 동작을 확인해 주세요.");
            }
            store.save(order);
            store.audit("ORDER", id, actor, before, order.status, action, "");
            return null;
        });
    }

    static void tracking(Shipment shipment, OrderController.Tracking input) {
        if (input == null) throw invalid("TRACKING_REQUIRED", "택배사와 운송장 번호를 입력해 주세요.");
        shipment.carrier = required(input.carrier(), 60, "택배사");
        shipment.trackingNumber = required(input.trackingNumber(), 80, "운송장 번호");
    }

    private static void expect(Order order, String status) {
        if (!order.status.equals(status)) throw conflict("ORDER_STATE_CONFLICT", "주문의 최신 상태를 확인해 주세요.", order.status);
    }
}
