package com.onawear.store;

import static com.onawear.store.Models.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;
import org.springframework.data.mongodb.MongoTransactionManager;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;

class SampleCatalogBootstrapTest {
    @Test
    void skipsWhenDisabledWithoutCheckingDatabase() {
        MongoTemplate mongo = mock(MongoTemplate.class);
        Store store = new Store(mongo, mock(MongoTransactionManager.class));

        SampleCatalogBootstrap.seed(store, false);

        verify(mongo, never()).count(any(Query.class), eq(Product.class));
        verify(mongo, never()).insert(any());
    }

    @Test
    void skipsWhenProductsAlreadyExist() {
        MongoTemplate mongo = mock(MongoTemplate.class);
        Store store = new Store(mongo, mock(MongoTransactionManager.class));
        when(mongo.count(any(Query.class), eq(Product.class))).thenReturn(1L);

        SampleCatalogBootstrap.seed(store, true);

        verify(mongo).count(any(Query.class), eq(Product.class));
        verify(mongo, never()).insert(any());
    }

    @Test
    void seedsCategoriesProductsOptionsAndActiveCampaignsWhenEmpty() {
        MongoTemplate mongo = mock(MongoTemplate.class);
        Store store = new Store(mongo, mock(MongoTransactionManager.class));
        when(mongo.count(any(Query.class), eq(Product.class))).thenReturn(0L);
        when(mongo.insert(any())).thenAnswer(invocation -> invocation.getArgument(0));

        SampleCatalogBootstrap.seed(store, true);

        verify(mongo, times(5)).insert(any(Category.class));
        verify(mongo, times(15)).insert(any(Product.class));
        verify(mongo, times(43)).insert(any(Option.class));
        verify(mongo, times(2)).insert(any(Campaign.class));
    }
}
