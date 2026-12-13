package com.onawear.store;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.UUID;

import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import static com.onawear.store.Models.*;

@Component
class JobWorker {
    private static final Logger log = LoggerFactory.getLogger(JobWorker.class);
    private final Store store;
    private final CheckoutService checkout;
    private final RequestService requests;
    private final RestockAlerts restocks;
    private final JavaMailSender mail;
    private final StoreSettings settings;

    JobWorker(Store store, CheckoutService checkout, RequestService requests, RestockAlerts restocks,
            JavaMailSender mail, StoreSettings settings) {
        this.store = store;
        this.checkout = checkout;
        this.requests = requests;
        this.restocks = restocks;
        this.mail = mail;
        this.settings = settings;
    }

    @Scheduled(fixedDelay = 1000)
    void process() {
        for (int count = 0; count < 20; count++) {
            Job job = claim();
            if (job == null) return;
            try {
                boolean done = switch (job.type) {
                    case "PAYMENT" -> checkout.reconcile(job.subjectId);
                    case "REFUND" -> requests.reconcileRefund(job.subjectId, job.referenceVersion);
                    case "RESTOCK" -> restocks.dispatch(job.subjectId);
                    case "RESTOCK_EMAIL" -> !restocks.maySend(job.subjectId) || send(job);
                    case "EMAIL" -> send(job);
                    default -> throw new IllegalStateException("Unknown job type");
                };
                update(job, done, null);
            } catch (Exception failure) {
                log.error("Job failed id={} type={} targetId={} attempts={} exception={} message={}",
                        job.id, job.type, job.subjectId, job.attempts,
                        failure.getClass().getName(), failure.getMessage(), failure);
                update(job, false, failure.getClass().getSimpleName());
            }
        }
    }

    private Job claim() {
        Instant now = Instant.now();
        Criteria due = new Criteria().orOperator(
                Criteria.where("status").is("READY").and("nextRun").lte(now),
                Criteria.where("status").is("RUNNING").and("leaseUntil").lte(now));
        Query query = Query.query(due).with(Sort.by("nextRun", "_id"));
        Update claim = new Update().set("status", "RUNNING").set("leaseUntil", now.plusSeconds(60))
                .set("leaseId", UUID.randomUUID().toString()).inc("attempts", 1);
        return store.mongo.findAndModify(query, claim, FindAndModifyOptions.options().returnNew(true), Job.class);
    }

    private boolean send(Job job) throws Exception {
        if (job.id.startsWith("reset:")) {
            ResetToken reset = store.get(ResetToken.class, job.subjectId);
            if (reset == null || !reset.expiresAt.isAfter(Instant.now()) || reset.usedAt != null) return true;
            Customer customer = store.get(Customer.class, reset.customerId);
            if (customer == null || !customer.active || customer.sessionVersion != reset.sessionVersion) return true;
        }
        var message = mail.createMimeMessage();
        var helper = new MimeMessageHelper(message, StandardCharsets.UTF_8.name());
        helper.setFrom(settings.mailFrom());
        helper.setTo(job.recipient);
        helper.setSubject(job.title);
        helper.setText(job.message, false);
        String messageId = UUID.nameUUIDFromBytes(job.id.getBytes(StandardCharsets.UTF_8)).toString();
        message.setHeader("Message-ID", "<" + messageId + "@onawear>");
        mail.send(message);
        return true;
    }

    private void update(Job job, boolean done, String error) {
        Update update = new Update().unset("leaseId").unset("leaseUntil");
        if (done) {
            update.set("status", "DONE").unset("lastError").unset("recipient").unset("message");
        } else if (job.type.equals("EMAIL") && job.attempts >= 8) {
            log.error("Job dead-letter exhausted id={} type={} targetId={} attempts={} error={}",
                    job.id, job.type, job.subjectId, job.attempts, error);
            update.set("status", "FAILED").set("lastError", error);
            if (job.id.startsWith("reset:")) update.unset("recipient").unset("message");
        } else {
            long delay = job.type.equals("PAYMENT") ? 10 : Math.min(300, 2L << Math.min(job.attempts, 8));
            log.warn("Job retry scheduled id={} type={} targetId={} attempts={} nextDelaySeconds={} error={}",
                    job.id, job.type, job.subjectId, job.attempts, delay, error);
            update.set("status", "READY").set("lastError", error).set("nextRun", Instant.now().plusSeconds(delay));
        }
        Query query = Query.query(Criteria.where("_id").is(job.id).and("leaseId").is(job.leaseId));
        if (done && job.type.equals("RESTOCK_EMAIL")) {
            store.atomic(() -> {
                if (store.mongo.updateFirst(query, update, Job.class).getModifiedCount() == 1) {
                    restocks.remove(job.subjectId);
                }
                return null;
            });
        } else {
            store.mongo.updateFirst(query, update, Job.class);
        }
    }
}
