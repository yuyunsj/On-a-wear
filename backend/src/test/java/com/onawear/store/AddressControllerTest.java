package com.onawear.store;

import static com.onawear.store.Models.*;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;

import jakarta.servlet.http.HttpServletRequest;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.mongodb.MongoTransactionManager;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.http.HttpStatus;

class AddressControllerTest {
    private MongoTemplate mongo;
    private Store store;
    private AddressController addresses;
    private HttpServletRequest request;

    @BeforeEach
    void setUp() {
        mongo = mock(MongoTemplate.class);
        store = new Store(mongo, mock(MongoTransactionManager.class));
        addresses = new AddressController(store);
        request = mock(HttpServletRequest.class);
        when(request.getAttribute(StoreIdentity.SESSION_KEY)).thenReturn(new StoreIdentity("customer-1", "CUSTOMER", 1));
    }

    @Test
    void createsListsAndUpdatesAddressesWithDefaultSwitching() {
        when(mongo.count(any(Query.class), eq(Address.class))).thenReturn(0L);
        when(mongo.insert(any())).thenAnswer(invocation -> invocation.getArgument(0));
        AddressController.AddressView created = addresses.create(input(true), request);

        assertTrue(created.isDefault());
        verify(mongo).updateMulti(any(Query.class), any(), eq(Address.class));
        verify(mongo).insert(any(Address.class));

        when(mongo.find(any(Query.class), eq(Address.class))).thenReturn(List.of(address("address-1", true)));
        assertEquals(1, addresses.list(request).size());

        Address existing = address("address-1", false);
        when(mongo.findById(existing.id, Address.class)).thenReturn(existing);
        AddressController.AddressView updated = addresses.update(existing.id,
                new AddressController.AddressPatch(null, null, null, null, null, null, true), request);

        assertTrue(updated.isDefault());
        verify(mongo).save(existing);
    }

    @Test
    void enforcesTenAddressLimit() {
        when(mongo.count(any(Query.class), eq(Address.class))).thenReturn(10L);

        ApiFailure failure = assertThrows(ApiFailure.class, () -> addresses.create(input(false), request));

        assertEquals("ADDRESS_LIMIT", failure.code);
        assertEquals(HttpStatus.CONFLICT, failure.status);
        verify(mongo, never()).insert(any());
    }

    @Test
    void deletesOnlyOwnedAddressAndPromotesAnotherDefault() {
        Address existing = address("address-1", true);
        Address replacement = address("address-2", false);
        when(mongo.findById(existing.id, Address.class)).thenReturn(existing);
        when(mongo.find(any(Query.class), eq(Address.class))).thenReturn(List.of(replacement));

        addresses.delete(existing.id, request);

        verify(mongo).remove(existing);
        assertTrue(replacement.isDefault);
        verify(mongo).save(replacement);
    }

    @Test
    void rejectsAddressOwnedByAnotherCustomer() {
        Address existing = address("address-1", false);
        existing.customerId = "customer-2";
        when(mongo.findById(existing.id, Address.class)).thenReturn(existing);

        ApiFailure failure = assertThrows(ApiFailure.class, () -> addresses.update(existing.id,
                new AddressController.AddressPatch(null, null, null, null, null, null, null), request));

        assertEquals("NOT_FOUND", failure.code);
    }

    private static AddressController.AddressInput input(boolean isDefault) {
        return new AddressController.AddressInput("집", "홍길동", "010-1234-5678", "06236",
                "서울특별시 강남구 테헤란로 1", "101호", isDefault);
    }

    private static Address address(String id, boolean isDefault) {
        Address address = new Address();
        address.id = id;
        address.customerId = "customer-1";
        address.label = "집";
        address.recipient = "홍길동";
        address.phone = "010-1234-5678";
        address.postalCode = "06236";
        address.address1 = "서울특별시 강남구 테헤란로 1";
        address.address2 = "101호";
        address.isDefault = isDefault;
        return address;
    }
}
