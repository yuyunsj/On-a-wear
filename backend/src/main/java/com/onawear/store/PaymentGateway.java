package com.onawear.store;

import java.time.Instant;

import org.springframework.stereotype.Component;

import static com.onawear.store.ApiFailure.*;
import static com.onawear.store.Models.*;

interface PaymentGateway {
    record Result(String subjectId, String paymentId, String transactionId, long amount, String currency, String status) {}

    String name();
    boolean available();
    void open(Payment payment);
    Result lookup(Payment payment);
    Result refund(Payment payment, Refund refund);
}

@Component
class DemoGateway implements PaymentGateway {
    private final Store store;
    private final StoreSettings settings;

    DemoGateway(Store store, StoreSettings settings) {
        this.store = store;
        this.settings = settings;
    }

    @Override public String name() {
        return "demo";
    }

    @Override public boolean available() {
        return settings.demoPayment();
    }

    @Override public void open(Payment payment) {
        DemoTransaction transaction = new DemoTransaction();
        transaction.id = "payment:" + payment.id;
        transaction.subjectId = payment.id;
        transaction.paymentId = payment.id;
        transaction.amount = payment.amount;
        store.insert(transaction);
    }

    @Override public Result lookup(Payment payment) {
        DemoTransaction transaction = store.get(DemoTransaction.class, "payment:" + payment.id);
        if (transaction == null) return null;
        if (transaction.status.equals("PENDING") && !payment.expiresAt.isAfter(Instant.now())) {
            return setOutcome(payment, "CANCELLED", true);
        }
        return result(transaction);
    }

    Result complete(Payment payment, String outcome) {
        if (!available()) throw missing();
        if (!"APPROVED".equals(outcome) && !"FAILED".equals(outcome) && !"CANCELLED".equals(outcome)) {
            throw invalid("INVALID_OUTCOME", "결제 테스트 결과를 확인해 주세요.");
        }
        return setOutcome(payment, outcome, false);
    }

    private Result setOutcome(Payment payment, String outcome, boolean expiration) {
        return store.atomic(() -> {
            DemoTransaction transaction = store.require(DemoTransaction.class, "payment:" + payment.id);
            if (!transaction.status.equals("PENDING")) return result(transaction);
            boolean expired = !payment.expiresAt.isAfter(Instant.now());
            if (expiration && !expired) return result(transaction);
            transaction.status = expired ? "CANCELLED" : outcome;
            return result(store.save(transaction));
        });
    }

    @Override public Result refund(Payment payment, Refund refund) {
        if (!available()) throw unavailable("PAYMENT_UNAVAILABLE", "결제 서비스 설정을 확인해 주세요.");
        return store.atomic(() -> {
            String transactionId = "refund:" + refund.id + ":" + refund.attempt;
            DemoTransaction existing = store.get(DemoTransaction.class, transactionId);
            if (existing != null) return result(existing);
            DemoTransaction original = store.require(DemoTransaction.class, "payment:" + payment.id);
            DemoTransaction transaction = new DemoTransaction();
            transaction.id = transactionId;
            transaction.subjectId = refund.id;
            transaction.paymentId = payment.id;
            transaction.amount = refund.amount;
            transaction.status = original.status.equals("APPROVED") ? "APPROVED" : "FAILED";
            return result(store.insert(transaction));
        });
    }

    private Result result(DemoTransaction transaction) {
        return new Result(transaction.subjectId, transaction.paymentId, transaction.id,
                transaction.amount, transaction.currency, transaction.status);
    }
}
