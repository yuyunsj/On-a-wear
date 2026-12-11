package com.onawear.store;

import java.util.ArrayList;
import java.util.List;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.*;

import static com.onawear.store.ApiFailure.*;
import static com.onawear.store.Models.*;

@RestController
@RequestMapping("/api/me/restock-alerts")
class RestockController {
    private final RestockAlerts alerts;

    RestockController(RestockAlerts alerts) {
        this.alerts = alerts;
    }

    record Subscription(String optionId) {}

    @GetMapping
    List<RestockAlerts.AlertView> list(HttpServletRequest request) {
        return alerts.list(AuthController.actor(request));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void subscribe(@RequestBody Subscription input, HttpServletRequest request) {
        alerts.subscribe(AuthController.actor(request), required(input.optionId(), 80, "옵션"));
    }

    @DeleteMapping("/{optionId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void cancel(@PathVariable String optionId, HttpServletRequest request) {
        alerts.cancel(AuthController.actor(request), optionId);
    }
}

@Service
class RestockAlerts {
    private static final int BATCH_SIZE = 100;
    private final Store store;
    private final StoreSettings settings;

    RestockAlerts(Store store, StoreSettings settings) {
        this.store = store;
        this.settings = settings;
    }

    record AlertView(String optionId, String productId, String name, String color, String size, int available) {}

    List<AlertView> list(String customerId) {
        Query query = Query.query(Criteria.where("customerId").is(customerId)).with(OrderController.newest());
        List<AlertView> result = new ArrayList<>();
        for (RestockAlert alert : store.mongo.find(query, RestockAlert.class)) {
            Option option = store.get(Option.class, alert.optionId);
            if (option == null) continue;
            Product product = store.get(Product.class, option.productId);
            if (product != null) {
                result.add(new AlertView(option.id, product.id, product.name, option.color, option.size,
                        product.published ? option.available() : 0));
            }
        }
        return result;
    }

    void subscribe(String customerId, String optionId) {
        store.atomic(() -> {
            Option option = store.require(Option.class, optionId);
            Product product = store.require(Product.class, option.productId);
            if (!product.published || !option.active) throw missing();
            if (option.available() > 0 || store.mongo.exists(Query.query(subscription(customerId, optionId)), RestockAlert.class)) {
                return null;
            }
            store.recordCommerceActivity(customerId, true);
            // Updating the option forces concurrent stock changes to see this subscription or be retried.
            store.mongo.updateFirst(Query.query(Criteria.where("_id").is(optionId)),
                    new Update().inc("restockRevision", 1), Option.class);
            RestockAlert alert = new RestockAlert();
            alert.customerId = customerId;
            alert.optionId = optionId;
            store.insert(alert);
            return null;
        });
    }

    void cancel(String customerId, String optionId) {
        store.mongo.remove(Query.query(subscription(customerId, optionId)), RestockAlert.class);
    }

    boolean dispatch(String optionId) {
        return store.atomic(() -> {
            Option option = store.get(Option.class, optionId);
            if (option == null || option.available() < 1) return true;
            Product product = store.get(Product.class, option.productId);
            if (product == null || !product.published) return true;
            Query query = Query.query(Criteria.where("optionId").is(option.id).and("queued").is(false))
                    .with(Sort.by("_id")).limit(BATCH_SIZE);
            List<RestockAlert> pending = store.mongo.find(query, RestockAlert.class);
            String url = settings.publicUrl().replaceFirst("/+$", "") + "/products/" + product.id;
            String message = product.name + " (" + option.color + " / " + option.size + ") 옵션이 재입고되었습니다.\n" + url;
            for (RestockAlert alert : pending) {
                Customer customer = store.get(Customer.class, alert.customerId);
                if (customer == null || !customer.active) {
                    remove(alert.id);
                    continue;
                }
                alert.queued = true;
                store.save(alert);
                store.emailJob("restock-email:" + alert.id, "RESTOCK_EMAIL", alert.id, customer.email,
                        "재입고 알림", message);
            }
            return pending.size() < BATCH_SIZE;
        });
    }

    boolean maySend(String alertId) {
        RestockAlert alert = store.get(RestockAlert.class, alertId);
        Customer customer = alert == null ? null : store.get(Customer.class, alert.customerId);
        return customer != null && customer.active;
    }

    void remove(String alertId) {
        store.mongo.remove(Query.query(Criteria.where("_id").is(alertId)), RestockAlert.class);
    }

    private Criteria subscription(String customerId, String optionId) {
        return Criteria.where("customerId").is(customerId).and("optionId").is(optionId);
    }
}
