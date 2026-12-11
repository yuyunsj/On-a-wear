package com.onawear.store;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.*;

import static com.onawear.store.ApiFailure.*;
import static com.onawear.store.Models.*;

@RestController
@RequestMapping("/api")
class CheckoutController {
    private final CheckoutService checkout;
    private final DemoGateway demo;

    CheckoutController(CheckoutService checkout, DemoGateway demo) {
        this.checkout = checkout;
        this.demo = demo;
    }

    record ShippingInput(String buyerName, String buyerEmail, String buyerPhone, Destination destination) {}
    record StartPayment(int quoteVersion) {}
    record DemoOutcome(String outcome) {}

    @PostMapping("/checkouts")
    @ResponseStatus(HttpStatus.CREATED)
    Checkout create(HttpServletRequest request) {
        return checkout.create(AuthController.actor(request));
    }

    @GetMapping("/checkouts/{id}")
    Checkout get(@PathVariable String id, HttpServletRequest request) {
        return checkout.owned(id, AuthController.actor(request));
    }

    @PatchMapping("/checkouts/{id}")
    Checkout update(@PathVariable String id, @RequestBody ShippingInput input, HttpServletRequest request) {
        return checkout.update(id, AuthController.actor(request), input);
    }

    @PostMapping("/checkouts/{id}/payment-attempts")
    CheckoutService.PaymentView begin(@PathVariable String id, @RequestBody StartPayment input,
            HttpServletRequest request) {
        return checkout.begin(id, AuthController.actor(request), input.quoteVersion());
    }

    @PostMapping("/checkouts/{id}/payment-attempts/{attemptId}/confirm")
    CheckoutService.PaymentView confirm(@PathVariable String id, @PathVariable String attemptId,
            HttpServletRequest request) {
        Payment payment = checkout.ownedPayment(id, attemptId, AuthController.actor(request));
        checkout.reconcile(payment.id);
        return checkout.status(id, payment.customerId);
    }

    @GetMapping("/checkouts/{id}/payment-status")
    CheckoutService.PaymentView status(@PathVariable String id, HttpServletRequest request) {
        return checkout.status(id, AuthController.actor(request));
    }

    @PostMapping("/demo/checkouts/{id}/payment-attempts/{attemptId}/outcome")
    CheckoutService.PaymentView demoPayment(@PathVariable String id, @PathVariable String attemptId,
            @RequestBody DemoOutcome input, HttpServletRequest request) {
        Payment payment = checkout.ownedPayment(id, attemptId, AuthController.actor(request));
        demo.complete(payment, input.outcome());
        checkout.reconcile(payment.id);
        return checkout.status(id, payment.customerId);
    }
}

@Service
class CheckoutService {
    private final Store store;
    private final CartService carts;
    private final Inventory inventory;
    private final StoreSettings settings;
    private final PaymentGateway gateway;

    CheckoutService(Store store, CartService carts, Inventory inventory, StoreSettings settings, PaymentGateway gateway) {
        this.store = store;
        this.carts = carts;
        this.inventory = inventory;
        this.settings = settings;
        this.gateway = gateway;
    }

    record PaymentView(String checkoutId, String attemptId, String provider, String status, String orderId,
                       long amount, String currency, boolean retryable, Instant expiresAt) {}
    record StartResult(Checkout checkout, Payment payment, boolean newQuote) {}

    Checkout create(String customerId) {
        return store.atomic(() -> {
            Customer customer = store.require(Customer.class, customerId);
            Cart cart = carts.document(customerId);
            Checkout previous = store.get(Checkout.class, cart.activeCheckoutId);
            Payment attempt = store.get(Payment.class, cart.activePaymentAttemptId);
            if (previous != null && attempt != null && attempt.status.equals("PENDING")) return previous;
            List<PurchaseLine> selected = carts.selected(customerId);
            if (previous != null && editable(previous) && previous.lines.equals(selected)) return previous;
            Checkout checkout = new Checkout();
            checkout.customerId = customerId;
            checkout.buyerName = customer.name;
            checkout.buyerEmail = customer.email;
            checkout.buyerPhone = customer.phone;
            checkout.shippingFee = settings.shippingFee();
            quote(checkout, selected);
            checkout.expiresAt = Instant.now().plus(settings.checkoutMinutes(), ChronoUnit.MINUTES);
            cart.activeCheckoutId = checkout.id;
            cart.activePaymentAttemptId = null;
            store.save(cart);
            return store.insert(checkout);
        });
    }

    Checkout owned(String id, String customerId) {
        Checkout checkout = store.require(Checkout.class, id);
        if (!checkout.customerId.equals(customerId)) throw missing();
        return checkout;
    }

    Payment ownedPayment(String checkoutId, String attemptId, String customerId) {
        Checkout checkout = owned(checkoutId, customerId);
        Payment payment = store.require(Payment.class, attemptId);
        if (!payment.checkoutId.equals(checkout.id) || !payment.customerId.equals(customerId)) throw missing();
        return payment;
    }

    Checkout update(String id, String customerId, CheckoutController.ShippingInput input) {
        return store.atomic(() -> {
            Checkout checkout = owned(id, customerId);
            activeCart(checkout);
            if (!editable(checkout)) throw conflict("CHECKOUT_LOCKED", "현재 주문서의 결제 상태를 확인해 주세요.");
            checkout.buyerName = required(input.buyerName(), 80, "주문자");
            checkout.buyerEmail = AuthController.email(input.buyerEmail());
            checkout.buyerPhone = phone(input.buyerPhone());
            checkout.destination = destination(input.destination());
            quote(checkout, currentLines(checkout));
            return store.save(checkout);
        });
    }

    PaymentView begin(String id, String customerId, int quoteVersion) {
        StartResult result = store.atomic(() -> {
            Checkout checkout = owned(id, customerId);
            Payment previous = store.get(Payment.class, checkout.attemptId);
            if (previous != null && (previous.status.equals("PENDING") || previous.status.equals("APPROVED"))) {
                return new StartResult(checkout, previous, false);
            }
            Cart cart = activeCart(checkout);
            if (!editable(checkout)) throw conflict("CHECKOUT_EXPIRED", "장바구니에서 주문서를 다시 작성해 주세요.");
            if (!gateway.available()) throw unavailable("PAYMENT_UNAVAILABLE", "결제 서비스가 설정되지 않았습니다.");
            if (checkout.destination == null) throw invalid("SHIPPING_REQUIRED", "배송 정보를 입력해 주세요.");
            List<PurchaseLine> current = currentLines(checkout);
            if (!current.equals(checkout.lines) || checkout.shippingFee != settings.shippingFee()) {
                checkout.shippingFee = settings.shippingFee();
                quote(checkout, current);
                store.save(checkout);
                return new StartResult(checkout, null, true);
            }
            if (quoteVersion != checkout.quoteVersion) return new StartResult(checkout, null, true);
            store.recordCommerceActivity(customerId, true);
            Payment payment = new Payment();
            payment.checkoutId = checkout.id;
            payment.customerId = customerId;
            payment.provider = gateway.name();
            payment.amount = checkout.total;
            payment.expiresAt = checkout.expiresAt;
            for (PurchaseLine line : checkout.lines) {
                inventory.reserve("PAYMENT", payment.id, line.optionId(), line.quantity(), customerId);
            }
            store.insert(payment);
            gateway.open(payment);
            checkout.attemptId = payment.id;
            cart.activePaymentAttemptId = payment.id;
            store.save(cart);
            store.save(checkout);
            store.enqueue("payment:" + payment.id, "PAYMENT", payment.id, 0, Instant.now().plusSeconds(5));
            return new StartResult(checkout, payment, false);
        });
        if (result.newQuote()) {
            throw conflict("QUOTE_CHANGED", "최신 주문 금액을 확인한 뒤 결제를 다시 시작해 주세요.", result.checkout());
        }
        return view(result.checkout(), result.payment());
    }

    PaymentView status(String id, String customerId) {
        Checkout checkout = owned(id, customerId);
        return view(checkout, store.get(Payment.class, checkout.attemptId));
    }

    boolean reconcile(String attemptId) {
        Payment payment = store.require(Payment.class, attemptId);
        if (!payment.status.equals("PENDING")) return true;
        if (!gateway.available() || !gateway.name().equals(payment.provider)) return false;
        PaymentGateway.Result result = gateway.lookup(payment);
        if (result == null || result.status().equals("PENDING")) return false;
        if (!payment.id.equals(result.subjectId()) || !payment.id.equals(result.paymentId())
                || payment.amount != result.amount() || !payment.currency.equals(result.currency())
                || result.transactionId() == null) return false;
        return store.atomic(() -> {
            Payment current = store.require(Payment.class, payment.id);
            if (!current.status.equals("PENDING")) return true;
            Checkout checkout = store.require(Checkout.class, current.checkoutId);
            if (!current.id.equals(checkout.attemptId)) return false;
            switch (result.status()) {
                case "APPROVED" -> approve(checkout, current);
                case "FAILED", "CANCELLED" -> inventory.settleAll("PAYMENT", current.id, false, current.customerId);
                default -> { return false; }
            }
            current.status = result.status();
            current.transactionId = result.transactionId();
            current.resolvedAt = Instant.now();
            store.save(current);
            return true;
        });
    }

    private void approve(Checkout checkout, Payment payment) {
        Order order = new Order();
        order.checkoutId = checkout.id;
        order.paymentId = payment.id;
        order.customerId = checkout.customerId;
        order.buyerName = checkout.buyerName;
        order.buyerEmail = checkout.buyerEmail;
        order.buyerPhone = checkout.buyerPhone;
        order.destination = checkout.destination;
        order.total = checkout.total;
        order.shippingFee = checkout.shippingFee;
        for (PurchaseLine purchased : checkout.lines) {
            OrderLine line = new OrderLine();
            line.originalLineId = line.id;
            line.productId = purchased.productId();
            line.optionId = purchased.optionId();
            line.name = purchased.name();
            line.color = purchased.color();
            line.size = purchased.size();
            line.quantity = purchased.quantity();
            line.unitPrice = purchased.unitPrice();
            order.lines.add(line);
        }
        inventory.settleAll("PAYMENT", payment.id, true, payment.customerId);
        store.insert(order);
        checkout.orderId = order.id;
        store.save(checkout);
        carts.removePurchased(checkout);
        store.audit("ORDER", order.id, payment.customerId, null, order.status, "결제 승인", "");
        String summary = order.lines.stream().map(line -> line.name + " × " + line.quantity)
                .collect(java.util.stream.Collectors.joining("\n"));
        store.email("order-paid:" + order.id, order.id, order.buyerEmail, "주문·결제 완료",
                "주문번호 " + order.id + "\n" + summary + "\n결제 금액 " + order.total + "원\n"
                        + settings.publicUrl() + "/mypage/orders/" + order.id);
    }

    private Cart activeCart(Checkout checkout) {
        Cart cart = carts.document(checkout.customerId);
        if (!checkout.id.equals(cart.activeCheckoutId)) {
            throw conflict("CHECKOUT_SUPERSEDED", "장바구니에서 생성된 최신 주문서를 확인해 주세요.");
        }
        return cart;
    }

    private boolean editable(Checkout checkout) {
        if (checkout.orderId != null || !checkout.expiresAt.isAfter(Instant.now())) return false;
        Payment payment = store.get(Payment.class, checkout.attemptId);
        return payment == null || (!payment.status.equals("PENDING") && !payment.status.equals("APPROVED"));
    }

    private List<PurchaseLine> currentLines(Checkout checkout) {
        return checkout.lines.stream().map(line -> carts.purchase(line.optionId(), line.cartLineId(), line.quantity())).toList();
    }

    private void quote(Checkout checkout, List<PurchaseLine> lines) {
        checkout.lines = lines;
        checkout.itemsTotal = lines.stream().mapToLong(PurchaseLine::amount).sum();
        checkout.total = checkout.itemsTotal + checkout.shippingFee;
        checkout.quoteVersion++;
    }

    private PaymentView view(Checkout checkout, Payment payment) {
        boolean expired = !checkout.expiresAt.isAfter(Instant.now());
        String status = payment == null ? (expired ? "EXPIRED" : "READY") : payment.status;
        if (expired && ("FAILED".equals(status) || "CANCELLED".equals(status))) status = "EXPIRED";
        boolean retryable = !expired && ("FAILED".equals(status) || "CANCELLED".equals(status));
        return new PaymentView(checkout.id, payment == null ? null : payment.id, payment == null ? null : payment.provider,
                status, checkout.orderId, payment == null ? checkout.total : payment.amount, "KRW", retryable, checkout.expiresAt);
    }

    static Destination destination(Destination input) {
        if (input == null) throw invalid("SHIPPING_REQUIRED", "배송지를 입력해 주세요.");
        String postcode = required(input.postcode(), 5, "우편번호");
        if (!postcode.matches("[0-9]{5}")) throw invalid("INVALID_POSTCODE", "국내 우편번호 5자리를 입력해 주세요.");
        return new Destination(required(input.recipient(), 80, "수령인"), phone(input.phone()), postcode,
                required(input.address(), 240, "주소"), optional(input.detail(), 180, "상세주소"),
                optional(input.memo(), 300, "배송 메모"));
    }

    private static String phone(String value) {
        String phone = required(value, 30, "연락처");
        if (!phone.matches("[0-9+() -]{8,30}") || phone.replaceAll("\\D", "").length() < 8) {
            throw invalid("INVALID_PHONE", "연락처를 확인해 주세요.");
        }
        return phone;
    }
}
