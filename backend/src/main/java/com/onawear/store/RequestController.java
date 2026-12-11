package com.onawear.store;

import java.time.Instant;
import java.util.List;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import static com.onawear.store.ApiFailure.*;
import static com.onawear.store.Models.*;

@RestController
@RequestMapping("/api")
class RequestController {
    private final RequestService requests;
    private final Orders orders;
    private final Store store;

    RequestController(RequestService requests, Orders orders, Store store) {
        this.requests = requests;
        this.orders = orders;
        this.store = store;
    }

    record Selection(String orderLineId, int quantity, String replacementOptionId) {}
    record Submission(String type, List<Selection> lines, String reason, String description, Destination pickup,
                      String customerEmail, String policyExceptionReason, Long expectedRefundAmount) {}
    record Inspection(String orderLineId, int approved, int resellable) {}
    record Action(Long version, String action, String reason, String publicMessage, String internalMemo,
                  OrderController.Tracking tracking, List<Inspection> inspections, boolean waiveReturnFee) {}
    record RefundInput(Long version, Long expectedAmount, String reason) {}
    record Event(Instant createdAt, String state, String message) {}
    record RefundView(String id, long amount, String status) {}
    record PublicRequest(String id, String orderId, String type, String status, List<RequestLine> lines,
                         String reason, String publicMessage, Destination pickup, Shipment collection,
                         Shipment replacement, Shipment sendBack, Instant createdAt, List<Event> history, RefundView refund) {}
    record AdminRequest(OrderRequest request, Order order, List<Audit> history, Refund refund) {}
    record AdminSummary(String id, String orderId, String type, String status, int itemCount,
                        String orderStatus, Instant collectedAt, Instant createdAt) {}

    @GetMapping("/me/orders/{orderId}/request-eligibility")
    List<RequestService.Eligibility> eligibility(@PathVariable String orderId, HttpServletRequest request) {
        return requests.eligibility(orders.owned(orderId, AuthController.actor(request)));
    }

    @PostMapping("/me/orders/{orderId}/requests/preview")
    RequestService.Quote preview(@PathVariable String orderId, @RequestBody Submission input,
            HttpServletRequest request) {
        return requests.preview(orders.owned(orderId, AuthController.actor(request)), input);
    }

    @PostMapping("/me/orders/{orderId}/requests")
    @ResponseStatus(HttpStatus.CREATED)
    PublicRequest submit(@PathVariable String orderId, @RequestBody Submission input, HttpServletRequest http) {
        return customerView(requests.submit(orderId, AuthController.actor(http), input, false));
    }

    @PostMapping("/admin/orders/{orderId}/requests")
    @ResponseStatus(HttpStatus.CREATED)
    AdminRequest submitForCustomer(@PathVariable String orderId, @RequestBody Submission input, HttpServletRequest http) {
        return adminView(requests.submit(orderId, AuthController.actor(http), input, true));
    }

    @GetMapping("/me/orders/{orderId}/requests")
    List<PublicRequest> customerRequests(@PathVariable String orderId, HttpServletRequest request) {
        orders.owned(orderId, AuthController.actor(request));
        return store.mongo.find(Query.query(Criteria.where("orderId").is(orderId)).with(OrderController.newest()), OrderRequest.class)
                .stream().map(this::customerView).toList();
    }

    @GetMapping("/me/orders/{orderId}/requests/{requestId}")
    PublicRequest customerRequest(@PathVariable String orderId, @PathVariable String requestId, HttpServletRequest http) {
        orders.owned(orderId, AuthController.actor(http));
        OrderRequest request = store.require(OrderRequest.class, requestId);
        if (!request.orderId.equals(orderId)) throw missing();
        return customerView(request);
    }

    @GetMapping("/admin/requests")
    CatalogController.Page<AdminSummary> adminRequests(@RequestParam(required = false) String orderId,
            @RequestParam(required = false) String requestId, @RequestParam(required = false) String type,
            @RequestParam(required = false) String status, @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to, @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "24") int pageSize) {
        CatalogController.validatePage(page, pageSize);
        Criteria criteria = new Criteria();
        if (orderId != null) criteria.and("orderId").is(orderId);
        if (requestId != null) criteria.and("_id").is(requestId);
        if (type != null) criteria.and("type").is(type);
        if (status != null) criteria.and("status").is(status);
        if (from != null || to != null) OrderController.dateRange(criteria.and("createdAt"), from, to);
        Query query = Query.query(criteria);
        long total = store.mongo.count(query, OrderRequest.class);
        List<AdminSummary> items = store.mongo.find(query.with(OrderController.newest())
                        .skip((long) (page - 1) * pageSize).limit(pageSize), OrderRequest.class)
                .stream().map(request -> new AdminSummary(request.id, request.orderId, request.type, request.status,
                        request.lines.size(), store.require(Order.class, request.orderId).status,
                        request.collection.deliveredAt, request.createdAt)).toList();
        return new CatalogController.Page<>(items, page, pageSize, total);
    }

    @GetMapping("/admin/requests/{id}")
    AdminRequest adminRequest(@PathVariable String id) {
        return adminView(store.require(OrderRequest.class, id));
    }

    @PostMapping("/admin/requests/{id}/actions")
    AdminRequest action(@PathVariable String id, @RequestBody Action input, HttpServletRequest request) {
        return adminView(requests.action(id, input, AuthController.actor(request)));
    }

    @PostMapping("/admin/requests/{id}/refunds")
    AdminRequest refund(@PathVariable String id, @RequestBody RefundInput input, HttpServletRequest request) {
        return adminView(requests.startRefund(id, input, AuthController.actor(request)));
    }

    @PostMapping("/admin/refunds/{id}/retry")
    AdminRequest retry(@PathVariable String id, @RequestBody RefundInput input, HttpServletRequest request) {
        return adminView(requests.retryRefund(id, input, AuthController.actor(request)));
    }

    private PublicRequest customerView(OrderRequest request) {
        List<Event> history = orders.history(request.id).stream()
                .filter(entry -> !java.util.Objects.equals(entry.fromState, entry.toState))
                .map(entry -> new Event(entry.createdAt, entry.toState, entry.publicMessage)).toList();
        Refund refund = store.get(Refund.class, request.refundId);
        RefundView refundView = refund == null ? null : new RefundView(refund.id, refund.amount, refund.status);
        return new PublicRequest(request.id, request.orderId, request.type, request.status, request.lines, request.reason,
                request.publicMessage, request.pickup, request.collection, request.replacement, request.sendBack,
                request.createdAt, history, refundView);
    }

    private AdminRequest adminView(OrderRequest request) {
        return new AdminRequest(request, store.require(Order.class, request.orderId), orders.history(request.id),
                store.get(Refund.class, request.refundId));
    }
}
