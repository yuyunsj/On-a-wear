package com.onawear.store;

import static com.onawear.store.Models.*;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.mongodb.client.result.UpdateResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.data.mongodb.MongoTransactionManager;

class InventoryTest {
    private MongoTemplate mongo;
    private Store store;
    private Inventory inventory;

    @BeforeEach
    void setUp() {
        mongo = mock(MongoTemplate.class);
        store = new Store(mongo, mock(MongoTransactionManager.class));
        inventory = new Inventory(store);
    }

    @Test
    void atomicallyUpdatesOptionAndInsertsStockMovement() {
        OptionFixture fixture = option(10, 2);
        when(mongo.updateFirst(any(Query.class), any(Update.class), eq(Models.Option.class)))
                .thenReturn(UpdateResult.acknowledged(1, 1L, null));

        Option changed = inventory.change(fixture.option, 5, 1, "ORDER", "order-1", "customer-1", "reserve");

        assertEquals(15, changed.stock);
        assertEquals(3, changed.reserved);
        assertEquals(5, changed.version);
        verify(mongo).updateFirst(any(Query.class), any(Update.class), eq(Models.Option.class));
        verify(mongo).insert(org.mockito.ArgumentMatchers.<Object>argThat(value -> value instanceof StockMovement movement
                && movement.optionId.equals(fixture.option.id)
                && movement.stockDelta == 5
                && movement.reservedDelta == 1
                && movement.stockAfter == 15
                && movement.reservedAfter == 3));
    }

    @Test
    void throwsStockConflictWhenAtomicUpdateDoesNotMatch() {
        OptionFixture fixture = option(10, 2);
        when(mongo.updateFirst(any(Query.class), any(Update.class), eq(Models.Option.class)))
                .thenReturn(UpdateResult.acknowledged(0, 0L, null));

        ApiFailure failure = assertThrows(ApiFailure.class,
                () -> inventory.change(fixture.option, 1, 0, "ORDER", "order-1", "customer-1", ""));

        assertEquals("STOCK_CONFLICT", failure.code);
        verify(mongo, never()).insert(any());
    }

    @Test
    void rejectsStockBelowReservedBeforeDatabaseUpdate() {
        OptionFixture fixture = option(5, 5);

        ApiFailure failure = assertThrows(ApiFailure.class,
                () -> inventory.change(fixture.option, -1, 0, "ORDER", "order-1", "customer-1", ""));

        assertEquals("STOCK_CONFLICT", failure.code);
        verify(mongo, never()).updateFirst(any(Query.class), any(Update.class), eq(Models.Option.class));
    }

    @Test
    void enqueuesRestockWhenAvailableStockBecomesPositive() {
        OptionFixture fixture = option(0, 0);
        when(mongo.updateFirst(any(Query.class), any(Update.class), eq(Models.Option.class)))
                .thenReturn(UpdateResult.acknowledged(1, 1L, null));

        inventory.change(fixture.option, 3, 0, "RECEIPT", "receipt-1", "admin-1", "restock");

        verify(mongo).insert(org.mockito.ArgumentMatchers.<Object>argThat(value -> value instanceof Job job
                && "RESTOCK".equals(job.type)
                && fixture.option.id.equals(job.subjectId)));
    }

    private static OptionFixture option(int stock, int reserved) {
        Models.Option option = new Models.Option();
        option.stock = stock;
        option.reserved = reserved;
        option.version = 4;
        return new OptionFixture(option);
    }

    private record OptionFixture(Models.Option option) {}
}
