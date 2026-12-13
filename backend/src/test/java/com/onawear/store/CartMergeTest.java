package com.onawear.store;

import static com.onawear.store.Models.*;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.function.Supplier;

import org.junit.jupiter.api.Test;

class CartMergeTest {
    @Test
    void capsMergedLineQuantityAt99() {
        Store store = mockStore();
        Cart guest = cartWithLine("option-1", 70);
        Cart customer = cartWithLine("option-1", 40);
        when(store.get(Cart.class, "guest")).thenReturn(guest);
        when(store.get(Cart.class, "customer")).thenReturn(customer);

        assertTrue(new CartService(store, null).merge("guest", "customer"));

        assertEquals(99, customer.lines.get("option-1").quantity);
    }

    @Test
    void capsDistinctMergedOptionsAt100() {
        Store store = mockStore();
        Cart guest = cartWithLine("option-new", 1);
        Cart customer = new Cart();
        for (int index = 0; index < 100; index++) {
            customer.lines.put("option-" + index, new CartLine());
        }
        when(store.get(Cart.class, "guest")).thenReturn(guest);
        when(store.get(Cart.class, "customer")).thenReturn(customer);

        assertTrue(new CartService(store, null).merge("guest", "customer"));

        assertEquals(100, customer.lines.size());
        assertTrue(!customer.lines.containsKey("option-new"));
    }

    private static Cart cartWithLine(String optionId, int quantity) {
        Cart cart = new Cart();
        CartLine line = new CartLine();
        line.quantity = quantity;
        cart.lines.put(optionId, line);
        return cart;
    }

    @SuppressWarnings("unchecked")
    private static Store mockStore() {
        Store store = mock(Store.class);
        when(store.atomic(org.mockito.ArgumentMatchers.<Supplier<Boolean>>any()))
                .thenAnswer(invocation -> ((Supplier<Boolean>) invocation.getArgument(0)).get());
        return store;
    }
}
