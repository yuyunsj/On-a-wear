package com.onawear.store;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Service;

import static com.onawear.store.ApiFailure.*;
import static com.onawear.store.Models.*;

@Service
class RequestService {
    private static final Set<String> TYPES = Set.of("CANCEL", "EXCHANGE", "RETURN");

    private final Store store;
    private final Orders orders;
    private final Inventory inventory;
    private final StoreSettings settings;
    private final PaymentGateway gateway;

    RequestService(Store store, Orders orders, Inventory inventory, StoreSettings settings, PaymentGateway gateway) {
        this.store = store;
        this.orders = orders;
        this.inventory = inventory;
        this.settings = settings;
        this.gateway = gateway;
    }

    record Eligibility(String orderLineId, int maxQuantity, List<String> types, String unavailableReason) {}
    record Quote(long itemAmount, long shippingRefund, long deduction, long refundAmount) {}

    List<Eligibility> eligibility(Order order) {
        return order.lines.stream().map(line -> {
            if (line.remaining() == 0) return new Eligibility(line.id, 0, List.of(), "NO_REMAINING_QUANTITY");
            if (canCancel(order, line)) return new Eligibility(line.id, line.remaining(), List.of("CANCEL"), null);
            Instant delivered = deliveredAt(order, line);
            if (delivered == null) return new Eligibility(line.id, 0, List.of(), "DELIVERY_NOT_CONFIRMED");
            if (!insideWindow(delivered)) return new Eligibility(line.id, 0, List.of(), "REQUEST_WINDOW_CLOSED");
            return new Eligibility(line.id, line.remaining(), List.of("EXCHANGE", "RETURN"), null);
        }).toList();
    }

    Quote preview(Order order, RequestController.Submission input) {
        OrderRequest request = draft(order, input, false);
        return quote(order, request);
    }

    OrderRequest submit(String orderId, String actor, RequestController.Submission input, boolean admin) {
        return store.atomic(() -> {
            Order order = admin ? store.require(Order.class, orderId) : orders.owned(orderId, actor);
            if (admin && !order.buyerEmail.equals(AuthController.email(input.customerEmail()))) {
                throw invalid("CUSTOMER_MISMATCH", "주문 시 기록된 이메일을 확인해 주세요.");
            }
            String exception = admin ? optional(input.policyExceptionReason(), 500, "대리 접수 사유") : "";
            OrderRequest request = draft(order, input, !exception.isEmpty());
            request.reason = required(input.reason(), 150, "신청 사유");
            request.description = optional(input.description(), 2000, "추가 설명");
            if (!request.type.equals("CANCEL")) {
                request.pickup = input.pickup() == null ? order.destination : CheckoutService.destination(input.pickup());
            }
            Quote quote = quote(order, request);
            if (input.expectedRefundAmount() != null && input.expectedRefundAmount() != quote.refundAmount()) {
                throw conflict("REFUND_QUOTE_CHANGED", "최신 예상 환불액을 확인해 주세요.", quote);
            }
            store.recordCommerceActivity(order.customerId, !admin);
            for (RequestLine line : request.lines) orders.line(order, line.orderLineId).inRequest += line.quantity;
            if (request.type.equals("CANCEL")) order.pendingCancellations++;
            applyQuote(request, quote);
            store.save(order);
            store.insert(request);
            store.audit("REQUEST", request.id, actor, null, request.status, exception, "");
            notify(order, request, "신청 접수");
            return request;
        });
    }

    private OrderRequest draft(Order order, RequestController.Submission input, boolean waiveWindow) {
        String type = required(input.type(), 20, "신청 유형");
        if (!TYPES.contains(type)) throw invalid("INVALID_REQUEST_TYPE", "신청 유형을 확인해 주세요.");
        if (input.lines() == null || input.lines().isEmpty() || input.lines().size() > 100) {
            throw invalid("REQUEST_LINES_REQUIRED", "신청할 품목을 선택해 주세요.");
        }
        OrderRequest request = new OrderRequest();
        request.orderId = order.id;
        request.customerId = order.customerId;
        request.type = type;
        Set<String> seen = new HashSet<>();
        for (RequestController.Selection selection : input.lines()) {
            if (selection == null) throw invalid("INVALID_LINE", "신청 품목을 확인해 주세요.");
            String id = required(selection.orderLineId(), 80, "주문 품목");
            if (!seen.add(id)) throw invalid("DUPLICATE_LINE", "같은 품목은 수량을 합쳐 신청해 주세요.");
            OrderLine source = orders.line(order, id);
            int quantity = positiveQuantity(selection.quantity());
            if (quantity > source.remaining()) {
                throw conflict("REQUEST_QUANTITY_CHANGED", "신청 가능한 수량이 변경되었습니다.",
                        Map.of("orderLineId", id, "available", source.remaining()));
            }
            if (type.equals("CANCEL")) {
                if (!canCancel(order, source)) throw conflict("CANCELLATION_CLOSED", "배송 상태와 고객지원 안내를 확인해 주세요.");
            } else {
                Instant delivered = deliveredAt(order, source);
                if (delivered == null) throw conflict("DELIVERY_NOT_CONFIRMED", "수령 상태를 고객지원으로 확인해 주세요.");
                if (!waiveWindow && !insideWindow(delivered)) {
                    throw conflict("REQUEST_WINDOW_CLOSED", "신청 가능 기간이 지나 고객지원의 확인이 필요합니다.");
                }
            }
            RequestLine line = new RequestLine();
            line.orderLineId = id;
            line.quantity = quantity;
            line.approvedQuantity = quantity;
            if (type.equals("EXCHANGE")) {
                line.replacementOptionId = required(selection.replacementOptionId(), 80, "교환 옵션");
                validateReplacement(source, line.replacementOptionId, quantity);
            }
            request.lines.add(line);
        }
        if (type.equals("EXCHANGE")) {
            for (var entry : replacementQuantities(request).entrySet()) {
                Option option = store.require(Option.class, entry.getKey());
                if (option.available() < entry.getValue()) throw replacementUnavailable(option);
            }
        }
        return request;
    }

    private boolean canCancel(Order order, OrderLine item) {
        return item.sourceRequestId == null && (order.status.equals("PAID") || order.status.equals("PREPARING"));
    }

    private Instant deliveredAt(Order order, OrderLine item) {
        if (item.sourceRequestId == null) return order.shipment.deliveredAt;
        OrderRequest exchange = store.require(OrderRequest.class, item.sourceRequestId);
        return exchange.replacement.deliveredAt;
    }

    private boolean insideWindow(Instant deliveredAt) {
        return deliveredAt.plus(settings.returnDays(), ChronoUnit.DAYS).isAfter(Instant.now());
    }

    private void validateReplacement(OrderLine source, String optionId, int quantity) {
        Option option = store.require(Option.class, optionId);
        if (source.optionId.equals(option.id) || !source.productId.equals(option.productId)) {
            throw invalid("INVALID_REPLACEMENT", "동일 상품의 다른 색상 또는 사이즈를 선택해 주세요.");
        }
        Product product = store.require(Product.class, source.productId);
        if (source.unitPrice != product.price) throw conflict("EXCHANGE_PRICE_CHANGED", "동일 판매가의 상품으로만 교환할 수 있습니다.");
        if (option.available() < quantity) throw replacementUnavailable(option);
    }

    private ApiFailure replacementUnavailable(Option option) {
        return conflict("REPLACEMENT_UNAVAILABLE", "교환 옵션 재고가 부족합니다.",
                Map.of("optionId", option.id, "available", option.available()));
    }

    OrderRequest action(String id, RequestController.Action input, String actor) {
        String action = required(input.action(), 40, "처리 동작");
        return store.atomic(() -> {
            OrderRequest request = store.require(OrderRequest.class, id);
            version(request, input.version());
            Order order = store.require(Order.class, request.orderId);
            String reason = optional(input.reason(), 500, "처리 사유");
            if (input.publicMessage() != null) {
                request.publicMessage = optional(input.publicMessage(), 1000, "고객 안내");
            }
            if (input.internalMemo() != null) request.internalMemo = optional(input.internalMemo(), 4000, "내부 메모");
            String before = request.status;
            switch (action) {
                case "approve" -> approve(order, request, actor);
                case "reject" -> reject(order, request, actor);
                case "register-pickup" -> {
                    expect(request, "COLLECTING");
                    Orders.tracking(request.collection, input.tracking());
                    request.collection.shippedAt = Instant.now();
                }
                case "receive" -> {
                    expect(request, "COLLECTING");
                    request.collection.deliveredAt = Instant.now();
                    request.status = "INSPECTING";
                }
                case "inspect" -> inspect(order, request, input, actor);
                case "ship-replacement" -> shipReplacement(order, request, input.tracking(), actor);
                case "complete-exchange" -> completeExchange(order, request);
                case "register-send-back" -> {
                    boolean rejectedItems = request.lines.stream().anyMatch(line -> line.approvedQuantity < line.quantity);
                    if (request.collection.deliveredAt == null || !rejectedItems) {
                        throw conflict("RETURN_TO_CUSTOMER_UNAVAILABLE", "회수 및 반려 수량을 확인해 주세요.");
                    }
                    Orders.tracking(request.sendBack, input.tracking());
                    request.sendBack.shippedAt = Instant.now();
                }
                case "update-notes" -> { }
                default -> throw invalid("INVALID_ACTION", "신청 처리 동작을 확인해 주세요.");
            }
            store.save(order);
            saveState(request, actor, before, reason.isEmpty() ? action : reason);
            if (!before.equals(request.status)) {
                switch (request.status) {
                    case "REJECTED" -> notify(order, request, "신청 반려");
                    case "REPLACEMENT_SHIPPED" -> notify(order, request, "교환품 출고");
                    case "COMPLETED" -> notify(order, request, "신청 처리 완료");
                    default -> { }
                }
            }
            return request;
        });
    }

    private void approve(Order order, OrderRequest request, String actor) {
        expect(request, "SUBMITTED");
        if (request.type.equals("CANCEL")) {
            if (!canCancel(order, orders.line(order, request.lines.getFirst().orderLineId))) {
                throw conflict("CANCELLATION_CLOSED", "현재 출고 상태를 확인해 주세요.");
            }
            request.status = "REFUND_READY";
            applyQuote(request, quote(order, request));
            return;
        }
        if (request.type.equals("EXCHANGE")) {
            for (RequestLine line : request.lines) {
                validateReplacement(orders.line(order, line.orderLineId), line.replacementOptionId, line.approvedQuantity);
            }
            for (var entry : replacementQuantities(request).entrySet()) {
                Option option = store.require(Option.class, entry.getKey());
                if (option.available() < entry.getValue()) throw replacementUnavailable(option);
                inventory.reserve("EXCHANGE", request.id, entry.getKey(), entry.getValue(), actor);
            }
        }
        request.status = "COLLECTING";
    }

    private void reject(Order order, OrderRequest request, String actor) {
        if (!Set.of("SUBMITTED", "COLLECTING", "INSPECTING").contains(request.status)) {
            throw conflict("REQUEST_STATE_CONFLICT", "현재 상태에서는 반려할 수 없습니다.", request.status);
        }
        request.publicMessage = required(request.publicMessage, 1000, "공개 반려 사유");
        if (request.type.equals("CANCEL")) order.pendingCancellations--;
        if (request.type.equals("EXCHANGE") && !request.status.equals("SUBMITTED")) {
            inventory.settleAll("EXCHANGE", request.id, false, actor);
        }
        for (RequestLine line : request.lines) {
            orders.line(order, line.orderLineId).inRequest -= line.approvedQuantity;
            line.approvedQuantity = 0;
        }
        request.status = "REJECTED";
        applyQuote(request, new Quote(0, 0, 0, 0));
    }

    private void inspect(Order order, OrderRequest request, RequestController.Action input, String actor) {
        expect(request, "INSPECTING");
        if (input.inspections() == null || input.inspections().size() != request.lines.size()) {
            throw invalid("INSPECTION_REQUIRED", "모든 품목의 검수 결과를 입력해 주세요.");
        }
        if (input.waiveReturnFee()) required(input.reason(), 500, "반품비 면제 사유");
        Map<String, RequestController.Inspection> inspection = new HashMap<>();
        for (RequestController.Inspection result : input.inspections()) {
            if (result == null) throw invalid("INVALID_INSPECTION", "검수 결과를 확인해 주세요.");
            if (inspection.putIfAbsent(result.orderLineId(), result) != null) {
                throw invalid("DUPLICATE_LINE", "검수 품목이 중복되었습니다.");
            }
        }
        boolean hasRejected = false;
        int approved = 0;
        for (RequestLine line : request.lines) {
            RequestController.Inspection result = inspection.get(line.orderLineId);
            if (result == null || result.approved() < 0 || result.approved() > line.approvedQuantity
                    || result.resellable() < 0 || result.resellable() > result.approved()) {
                throw invalid("INVALID_INSPECTION", "검수 승인 수량과 재판매 가능 수량을 확인해 주세요.");
            }
            int rejected = line.approvedQuantity - result.approved();
            if (rejected > 0) {
                hasRejected = true;
                orders.line(order, line.orderLineId).inRequest -= rejected;
                if (request.type.equals("EXCHANGE")) {
                    inventory.settle("EXCHANGE", request.id, line.replacementOptionId, rejected, false, actor);
                }
            }
            line.approvedQuantity = result.approved();
            line.resellable = result.resellable();
            approved += result.approved();
        }
        if (hasRejected) request.publicMessage = required(request.publicMessage, 1000, "공개 반려 사유");
        request.waiveReturnFee = input.waiveReturnFee();
        if (approved == 0) request.status = "REJECTED";
        else request.status = request.type.equals("EXCHANGE") ? "REPLACEMENT_READY" : "REFUND_READY";
        applyQuote(request, approved == 0 ? new Quote(0, 0, 0, 0) : quote(order, request));
    }

    private void shipReplacement(Order order, OrderRequest request, OrderController.Tracking tracking, String actor) {
        expect(request, "REPLACEMENT_READY");
        Orders.tracking(request.replacement, tracking);
        inventory.settleAll("EXCHANGE", request.id, true, actor);
        for (RequestLine line : request.lines) {
            OrderLine source = orders.line(order, line.orderLineId);
            source.inRequest -= line.approvedQuantity;
            source.exchanged += line.approvedQuantity;
            restock(source, line.resellable, request, actor);
        }
        request.replacement.shippedAt = Instant.now();
        request.status = "REPLACEMENT_SHIPPED";
    }

    private void completeExchange(Order order, OrderRequest request) {
        expect(request, "REPLACEMENT_SHIPPED");
        request.replacement.deliveredAt = Instant.now();
        for (RequestLine line : request.lines) {
            if (line.approvedQuantity == 0) continue;
            OrderLine old = orders.line(order, line.orderLineId);
            Option option = store.require(Option.class, line.replacementOptionId);
            OrderLine replacement = new OrderLine();
            replacement.originalLineId = old.originalLineId;
            replacement.sourceRequestId = request.id;
            replacement.productId = old.productId;
            replacement.optionId = option.id;
            replacement.name = old.name;
            replacement.color = option.color;
            replacement.size = option.size;
            replacement.unitPrice = old.unitPrice;
            replacement.quantity = line.approvedQuantity;
            order.lines.add(replacement);
        }
        request.status = "COMPLETED";
    }

    OrderRequest startRefund(String id, RequestController.RefundInput input, String actor) {
        return store.atomic(() -> {
            OrderRequest request = store.require(OrderRequest.class, id);
            if (request.refundId != null) return request;
            version(request, input.version());
            expect(request, "REFUND_READY");
            Order order = store.require(Order.class, request.orderId);
            if (request.type.equals("CANCEL") && order.activeCancellationRefundId != null) {
                throw conflict("CANCELLATION_REFUND_PENDING", "이 주문의 이전 취소 환불 결과를 먼저 확인해 주세요.");
            }
            Quote current = quote(order, request);
            confirmAmount(input, current);
            if (order.total - order.refunded - order.refundReserved < current.refundAmount()) {
                throw conflict("REFUND_BALANCE_CHANGED", "원결제의 환불 가능 잔액을 확인해 주세요.");
            }
            if (current.refundAmount() > 0 && !gateway.available()) {
                throw unavailable("PAYMENT_UNAVAILABLE", "결제 서비스 설정을 확인해 주세요.");
            }
            if (current.refundAmount() == 0) required(input.reason(), 500, "0원 환불 확정 사유");
            applyQuote(request, current);
            Refund refund = new Refund();
            refund.requestId = id;
            refund.orderId = order.id;
            refund.paymentId = order.paymentId;
            refund.amount = current.refundAmount();
            refund.attempt = 1;
            request.refundId = refund.id;
            order.refundReserved += refund.amount;
            if (request.type.equals("CANCEL")) order.activeCancellationRefundId = refund.id;
            if (current.shippingRefund() > 0) order.shippingRefundRequestId = request.id;
            store.insert(refund);
            if (current.refundAmount() == 0) {
                finish(order, request, refund, null, actor, input.reason());
            } else {
                String before = request.status;
                request.status = "REFUND_PENDING";
                store.save(order);
                saveState(request, actor, before, optional(input.reason(), 500, "실행 사유"));
                enqueueRefund(refund);
            }
            return request;
        });
    }

    OrderRequest retryRefund(String id, RequestController.RefundInput input, String actor) {
        return store.atomic(() -> {
            Refund refund = store.require(Refund.class, id);
            OrderRequest request = store.require(OrderRequest.class, refund.requestId);
            version(request, input.version());
            expect(request, "REFUND_RETRY_REQUIRED");
            if (!refund.status.equals("FAILED")) throw conflict("REFUND_UNRESOLVED", "환불 결과를 먼저 확인해 주세요.");
            if (input.expectedAmount() == null || input.expectedAmount() != refund.amount) {
                throw conflict("REFUND_QUOTE_CHANGED", "환불 금액을 다시 확인해 주세요.", refund.amount);
            }
            String reason = required(input.reason(), 500, "환불 재처리 사유");
            if (!gateway.available()) throw unavailable("PAYMENT_UNAVAILABLE", "결제 서비스 설정을 확인해 주세요.");
            refund.attempt++;
            refund.status = "PENDING";
            refund.updatedAt = Instant.now();
            store.save(refund);
            String before = request.status;
            request.status = "REFUND_PENDING";
            saveState(request, actor, before, reason);
            enqueueRefund(refund);
            return request;
        });
    }

    boolean reconcileRefund(String refundId, int attempt) {
        Refund refund = store.require(Refund.class, refundId);
        if (refund.attempt != attempt || !refund.status.equals("PENDING")) return true;
        Payment payment = store.require(Payment.class, refund.paymentId);
        if (!payment.status.equals("APPROVED") || !gateway.name().equals(payment.provider)) return false;
        PaymentGateway.Result result = gateway.refund(payment, refund);
        if (result == null || result.transactionId() == null || !refund.id.equals(result.subjectId())
                || !payment.id.equals(result.paymentId()) || result.amount() != refund.amount
                || !refund.currency.equals(result.currency())) return false;
        return store.atomic(() -> {
            Refund current = store.require(Refund.class, refund.id);
            if (current.attempt != attempt || !current.status.equals("PENDING")) return true;
            OrderRequest request = store.require(OrderRequest.class, current.requestId);
            if (!request.status.equals("REFUND_PENDING")) return false;
            switch (result.status()) {
                case "APPROVED" -> {
                    Order order = store.require(Order.class, current.orderId);
                    finish(order, request, current, result.transactionId(), "system", "환불 확정");
                }
                case "FAILED" -> {
                    current.status = "FAILED";
                    current.transactionId = result.transactionId();
                    current.updatedAt = Instant.now();
                    store.save(current);
                    String before = request.status;
                    request.status = "REFUND_RETRY_REQUIRED";
                    saveState(request, "system", before, "결제대행사 환불 실패 확정");
                }
                default -> { return false; }
            }
            return true;
        });
    }

    private void finish(Order order, OrderRequest request, Refund refund, String transactionId, String actor, String reason) {
        String before = request.status;
        for (RequestLine line : request.lines) {
            OrderLine source = orders.line(order, line.orderLineId);
            source.inRequest -= line.approvedQuantity;
            if (request.type.equals("CANCEL")) {
                source.cancelled += line.approvedQuantity;
                restock(source, line.approvedQuantity, request, actor);
            } else {
                source.returned += line.approvedQuantity;
                restock(source, line.resellable, request, actor);
            }
        }
        if (request.type.equals("CANCEL")) {
            order.pendingCancellations--;
            order.activeCancellationRefundId = null;
            if (order.lines.stream().allMatch(line -> line.quantity == line.cancelled)) {
                String state = order.status;
                order.status = "CANCELLED";
                store.audit("ORDER", order.id, actor, state, order.status, reason, "");
            }
        }
        order.refunded += refund.amount;
        order.refundReserved -= refund.amount;
        refund.status = "COMPLETED";
        refund.transactionId = transactionId;
        refund.updatedAt = Instant.now();
        request.status = "COMPLETED";
        store.save(order);
        store.save(refund);
        saveState(request, actor, before, reason);
        notify(order, request, "신청 처리 완료");
    }

    private Quote quote(Order order, OrderRequest request) {
        if (request.type.equals("EXCHANGE")) return new Quote(0, 0, 0, 0);
        long itemAmount = 0;
        Map<String, Integer> quantities = new HashMap<>();
        for (RequestLine line : request.lines) {
            OrderLine source = orders.line(order, line.orderLineId);
            itemAmount += source.unitPrice * line.approvedQuantity;
            quantities.put(line.orderLineId, line.approvedQuantity);
        }
        boolean shippingAlreadyAllocated = order.shippingRefundRequestId != null
                && !order.shippingRefundRequestId.equals(request.id);
        boolean fullCancellation = request.type.equals("CANCEL") && order.lines.stream()
                .allMatch(line -> line.cancelled + quantities.getOrDefault(line.id, 0) == line.quantity);
        long shippingRefund = fullCancellation && !shippingAlreadyAllocated ? order.shippingFee : 0;
        long deduction = request.type.equals("RETURN") && !request.waiveReturnFee
                ? Math.min(itemAmount, settings.returnFee()) : 0;
        return new Quote(itemAmount, shippingRefund, deduction, itemAmount + shippingRefund - deduction);
    }

    private void applyQuote(OrderRequest request, Quote quote) {
        request.itemAmount = quote.itemAmount();
        request.shippingRefund = quote.shippingRefund();
        request.deduction = quote.deduction();
        request.refundAmount = quote.refundAmount();
    }

    private void confirmAmount(RequestController.RefundInput input, Quote current) {
        if (input.expectedAmount() == null || input.expectedAmount() != current.refundAmount()) {
            throw conflict("REFUND_QUOTE_CHANGED", "최신 환불 산정 금액을 확인해 주세요.", current);
        }
    }

    private Map<String, Integer> replacementQuantities(OrderRequest request) {
        Map<String, Integer> quantities = new HashMap<>();
        for (RequestLine line : request.lines) quantities.merge(line.replacementOptionId, line.approvedQuantity, Integer::sum);
        return quantities;
    }

    private void restock(OrderLine source, int quantity, OrderRequest request, String actor) {
        if (quantity > 0) {
            inventory.change(store.require(Option.class, source.optionId), quantity, 0,
                    request.type + "_RESTOCK", request.id, actor, request.reason);
        }
    }

    private void expect(OrderRequest request, String state) {
        if (!request.status.equals(state)) throw conflict("REQUEST_STATE_CONFLICT", "신청의 최신 상태를 확인해 주세요.", request.status);
    }

    private void version(OrderRequest request, Long expected) {
        if (expected == null || expected != request.version) {
            throw conflict("VERSION_CONFLICT", "신청의 최신 상태를 다시 불러와 주세요.", request.version);
        }
    }

    private void saveState(OrderRequest request, String actor, String before, String reason) {
        request.version++;
        request.updatedAt = Instant.now();
        store.save(request);
        store.audit("REQUEST", request.id, actor, before, request.status, reason, request.publicMessage);
    }

    private void enqueueRefund(Refund refund) {
        store.enqueue("refund:" + refund.id + ":" + refund.attempt, "REFUND", refund.id, refund.attempt, Instant.now());
    }

    private void notify(Order order, OrderRequest request, String subject) {
        String detail = request.publicMessage;
        if (request.replacement.trackingNumber != null) detail += "\n" + request.replacement.carrier
                + " " + request.replacement.trackingNumber;
        if (request.refundId != null && request.status.equals("COMPLETED")) detail += "\n환불 금액 " + request.refundAmount + "원";
        store.email("request:" + request.id + ":" + request.status, request.id, order.buyerEmail, subject,
                "주문번호 " + order.id + "\n접수번호 " + request.id + "\n" + detail + "\n" + settings.publicUrl()
                        + "/mypage/orders/" + order.id + "/requests/" + request.id + "\n고객지원 " + settings.supportEmail());
    }
}
