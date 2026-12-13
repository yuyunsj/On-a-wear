package com.onawear.store;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.function.Supplier;

import com.mongodb.MongoException;
import jakarta.annotation.PostConstruct;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.MongoDatabaseFactory;
import org.springframework.data.mongodb.MongoTransactionManager;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.index.Index;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import static com.onawear.store.Models.*;

@Configuration
class MongoConfiguration {
    @Bean
    MongoTransactionManager transactionManager(MongoDatabaseFactory factory) {
        return new MongoTransactionManager(factory);
    }
}

@Component
class Store {
    private static final Logger log = LoggerFactory.getLogger(Store.class);
    final MongoTemplate mongo;
    private final TransactionTemplate transaction;

    Store(MongoTemplate mongo, MongoTransactionManager transactionManager) {
        this.mongo = mongo;
        this.transaction = new TransactionTemplate(transactionManager);
    }

    @PostConstruct
    void createIndexes() {
        index(Customer.class, ascending("email").unique());
        index(Admin.class, ascending("email").unique());
        index(ResetToken.class, ascending("tokenHash").unique());
        index(ResetToken.class, ascending("expiresAt").expire(Duration.ZERO));
        index(Product.class, ascending("code").unique());
        index(Product.class, ascending("published").on("categoryId", Sort.Direction.ASC)
                .on("createdAt", Sort.Direction.DESC));
        index(Option.class, ascending("code").unique());
        index(Option.class, ascending("productId").on("color", Sort.Direction.ASC).on("size", Sort.Direction.ASC).unique());
        index(Reservation.class, ascending("ownerId").on("optionId", Sort.Direction.ASC).unique());
        index(RestockAlert.class, ascending("customerId").on("optionId", Sort.Direction.ASC).unique());
        index(RestockAlert.class, ascending("optionId").on("queued", Sort.Direction.ASC));
        index(StockMovement.class, ascending("optionId").on("createdAt", Sort.Direction.DESC));
        index(Order.class, ascending("checkoutId").unique());
        index(Order.class, ascending("customerId").on("createdAt", Sort.Direction.DESC));
        index(Order.class, ascending("status").on("createdAt", Sort.Direction.DESC));
        index(OrderRequest.class, ascending("orderId").on("createdAt", Sort.Direction.DESC));
        index(OrderRequest.class, ascending("status").on("createdAt", Sort.Direction.DESC));
        index(OrderRequest.class, ascending("customerId").on("status", Sort.Direction.ASC));
        index(Payment.class, ascending("checkoutId").on("createdAt", Sort.Direction.DESC));
        index(Payment.class, ascending("customerId").on("status", Sort.Direction.ASC));
        index(Refund.class, ascending("requestId").unique());
        index(Audit.class, ascending("subjectId").on("createdAt", Sort.Direction.ASC));
        index(Job.class, ascending("status").on("nextRun", Sort.Direction.ASC));
        index(Job.class, ascending("status").on("leaseUntil", Sort.Direction.ASC));
        index(Review.class, ascending("orderId").on("orderLineId", Sort.Direction.ASC).unique());
        index(Review.class, ascending("productId").on("createdAt", Sort.Direction.DESC));
        index(Review.class, ascending("productId").on("hasPhotos", Sort.Direction.ASC)
                .on("createdAt", Sort.Direction.DESC));
        index(Review.class, ascending("customerId").on("createdAt", Sort.Direction.DESC));
        index(Address.class, ascending("customerId").on("isDefault", Sort.Direction.DESC)
                .on("createdAt", Sort.Direction.DESC));
        for (Class<?> type : List.of(Category.class, Campaign.class, Cart.class, Checkout.class, Review.class,
                Address.class, DemoTransaction.class)) {
            if (!mongo.collectionExists(type)) {
                try {
                    mongo.createCollection(type);
                } catch (RuntimeException failure) {
                    if (!mongo.collectionExists(type)) {
                        throw failure;
                    }
                }
            }
        }
    }

    private Index ascending(String field) {
        return new Index().on(field, Sort.Direction.ASC);
    }

    private void index(Class<?> type, Index index) {
        mongo.indexOps(type).createIndex(index);
    }

    <T> T atomic(Supplier<T> work) {
        for (int attempt = 1; ; attempt++) {
            try {
                return transaction.execute(status -> work.get());
            } catch (RuntimeException failure) {
                if (attempt >= 5 || !transientTransaction(failure)) {
                    throw failure;
                }
                log.warn("Mongo transaction retry attempt={} exception={} message={}",
                        attempt + 1, failure.getClass().getName(), failure.getMessage());
            }
        }
    }

    private boolean transientTransaction(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof MongoException mongoFailure &&
                    mongoFailure.hasErrorLabel(MongoException.TRANSIENT_TRANSACTION_ERROR_LABEL)) {
                return true;
            }
        }
        return false;
    }

    <T> T get(Class<T> type, String id) {
        return id == null ? null : mongo.findById(id, type);
    }

    <T> T require(Class<T> type, String id) {
        T value = get(type, id);
        if (value == null) throw ApiFailure.missing();
        return value;
    }

    <T> T first(Class<T> type, Criteria criteria) {
        return mongo.findOne(Query.query(criteria), type);
    }

    <T> List<T> list(Class<T> type, Criteria criteria) {
        return mongo.find(Query.query(criteria), type);
    }

    <T> T insert(T value) {
        return mongo.insert(value);
    }

    <T> T save(T value) {
        return mongo.save(value);
    }

    void recordCommerceActivity(String customerId, boolean requireActive) {
        // Updating the same account document serializes new order activity with withdrawal.
        Criteria criteria = Criteria.where("_id").is(customerId);
        if (requireActive) criteria.and("active").is(true);
        long matched = mongo.updateFirst(Query.query(criteria), new Update().inc("commerceRevision", 1),
                Customer.class).getMatchedCount();
        if (requireActive && matched == 0) throw ApiFailure.unauthorized();
    }

    void audit(String aggregate, String subject, String actor, String from, String to, String reason,
               String publicMessage) {
        Audit entry = new Audit();
        entry.aggregate = aggregate;
        entry.subjectId = subject;
        entry.actorId = actor;
        entry.fromState = from;
        entry.toState = to;
        entry.reason = reason;
        entry.publicMessage = publicMessage;
        insert(entry);
    }

    void enqueue(String key, String type, String subject, int referenceVersion, Instant runAt) {
        Job job = new Job();
        job.id = key;
        job.type = type;
        job.subjectId = subject;
        job.referenceVersion = referenceVersion;
        job.nextRun = runAt;
        insert(job);
    }

    void email(String key, String subject, String recipient, String title, String body) {
        emailJob(key, "EMAIL", subject, recipient, title, body);
    }

    void emailJob(String key, String type, String subject, String recipient, String title, String body) {
        Job job = new Job();
        job.id = key;
        job.type = type;
        job.subjectId = subject;
        job.recipient = recipient;
        job.title = title;
        job.message = body;
        insert(job);
    }
}
