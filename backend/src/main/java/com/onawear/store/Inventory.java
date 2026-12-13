package com.onawear.store;

import java.util.List;
import java.time.Instant;
import java.util.UUID;

import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Component;

import static com.onawear.store.ApiFailure.*;
import static com.onawear.store.Models.*;

@Component
class Inventory {
    private final Store store;

    Inventory(Store store) {
        this.store = store;
    }

    Option change(Option option, int stockDelta, int reservedDelta, String type, String subject, String actor, String reason) {
        int previousAvailable = option.available();
        int previousStock = option.stock;
        int previousReserved = option.reserved;
        long stock = (long) previousStock + stockDelta;
        long reserved = (long) previousReserved + reservedDelta;
        if (stock < reserved || reserved < 0 || stock > 100_000_000) {
            throw conflict("STOCK_CONFLICT", "현재 재고와 예약 수량을 확인해 주세요.", option.available());
        }
        Query query = Query.query(Criteria.where("_id").is(option.id)
                .and("version").is(option.version)
                .and("stock").is(previousStock)
                .and("reserved").is(previousReserved));
        Update update = new Update().inc("stock", stockDelta).inc("reserved", reservedDelta).inc("version", 1);
        if (store.mongo.updateFirst(query, update, Option.class).getMatchedCount() == 0) {
            throw conflict("STOCK_CONFLICT", "현재 재고와 예약 수량을 확인해 주세요.", option.available());
        }
        option.stock = (int) stock;
        option.reserved = (int) reserved;
        option.version++;
        StockMovement movement = new StockMovement();
        movement.optionId = option.id;
        movement.type = type;
        movement.subjectId = subject;
        movement.actorId = actor;
        movement.reason = reason;
        movement.stockDelta = stockDelta;
        movement.reservedDelta = reservedDelta;
        movement.stockAfter = option.stock;
        movement.reservedAfter = option.reserved;
        store.insert(movement);
        if (previousAvailable == 0 && option.available() > 0) queueRestock(option);
        return option;
    }

    void queueRestock(Option option) {
        store.enqueue("restock:" + UUID.randomUUID(), "RESTOCK", option.id, 0, Instant.now());
    }

    void reserve(String type, String owner, String optionId, int quantity, String actor) {
        Option option = store.require(Option.class, optionId);
        if (option.available() < quantity) {
            throw conflict("INSUFFICIENT_STOCK", "구매 가능한 수량을 확인해 주세요.", option.available());
        }
        change(option, 0, quantity, type + "_RESERVE", owner, actor, "");
        Reservation reservation = new Reservation();
        reservation.optionId = optionId;
        reservation.ownerId = owner;
        reservation.ownerType = type;
        reservation.quantity = quantity;
        store.insert(reservation);
    }

    void settle(String type, String owner, String optionId, int quantity, boolean consume, String actor) {
        Reservation reservation = store.first(Reservation.class, Criteria.where("ownerId").is(owner)
                .and("optionId").is(optionId).and("status").is("ACTIVE"));
        if (reservation == null || !type.equals(reservation.ownerType) || quantity < 1 || quantity > reservation.quantity) {
            throw conflict("RESERVATION_CONFLICT", "예약 정보를 확인해 주세요.");
        }
        Option option = store.require(Option.class, reservation.optionId);
        change(option, consume ? -quantity : 0, -quantity, type + (consume ? "_CONSUME" : "_RELEASE"), owner, actor, "");
        reservation.quantity -= quantity;
        if (reservation.quantity == 0) reservation.status = consume ? "CONSUMED" : "RELEASED";
        store.save(reservation);
    }

    void settleAll(String type, String owner, boolean consume, String actor) {
        List<Reservation> reservations = store.list(Reservation.class, Criteria.where("ownerId").is(owner)
                .and("ownerType").is(type).and("status").is("ACTIVE"));
        for (Reservation reservation : reservations) {
            settle(type, owner, reservation.optionId, reservation.quantity, consume, actor);
        }
    }
}
