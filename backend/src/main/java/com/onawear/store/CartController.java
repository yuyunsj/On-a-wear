package com.onawear.store;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.*;

import static com.onawear.store.ApiFailure.*;
import static com.onawear.store.Models.*;

@RestController
@RequestMapping("/api/cart")
class CartController {
    private final CartService service;

    CartController(CartService service) {
        this.service = service;
    }

    record AddItem(String optionId, int quantity) {}
    record UpdateItem(Integer quantity, Boolean selected) {}
    record SelectAll(boolean selected) {}

    @GetMapping
    CartService.CartView cart(HttpServletRequest request) {
        return service.view(service.cartId(request));
    }

    @PostMapping("/items")
    CartService.CartView add(@RequestBody AddItem input, HttpServletRequest request) {
        String id = service.cartId(request);
        service.add(id, required(input.optionId(), 80, "옵션"), positiveQuantity(input.quantity()));
        return service.view(id);
    }

    @PatchMapping("/items/{optionId}")
    CartService.CartView update(@PathVariable String optionId, @RequestBody UpdateItem input, HttpServletRequest request) {
        String id = service.cartId(request);
        service.update(id, optionId, input);
        return service.view(id);
    }

    @DeleteMapping("/items/{optionId}")
    CartService.CartView remove(@PathVariable String optionId, HttpServletRequest request) {
        String id = service.cartId(request);
        service.remove(id, optionId);
        return service.view(id);
    }

    @PatchMapping("/selection")
    CartService.CartView selectAll(@RequestBody SelectAll input, HttpServletRequest request) {
        String id = service.cartId(request);
        service.selectAll(id, input.selected());
        return service.view(id);
    }
}

@Service
class CartService {
    static final String GUEST_CART = "guestCart";
    private final Store store;
    private final StoreSettings settings;

    CartService(Store store, StoreSettings settings) {
        this.store = store;
        this.settings = settings;
    }

    record CartItem(String optionId, String productId, String name, String color, String size, String image,
                    int quantity, int available, long unitPrice, long amount, boolean selected, String status,
                    boolean priceChanged) {}
    record CartView(List<CartItem> items, long selectedItemsTotal, long shippingFee, int count) {}

    String cartId(HttpServletRequest request) {
        StoreIdentity identity = AuthController.identity(request);
        if (identity != null) {
            if (!"CUSTOMER".equals(identity.role())) throw unauthorized();
            return identity.id();
        }
        HttpSession session = request.getSession();
        synchronized (session) {
            String cartId = (String) session.getAttribute(GUEST_CART);
            if (cartId == null) {
                cartId = UUID.randomUUID().toString();
                session.setAttribute(GUEST_CART, cartId);
            }
            return cartId;
        }
    }

    Cart document(String id) {
        Cart cart = store.get(Cart.class, id);
        if (cart == null) {
            cart = new Cart();
            cart.id = id;
        } else if (cart.mergedInto != null) {
            throw conflict("CART_MERGED", "회원 장바구니를 다시 불러와 주세요.");
        }
        return cart;
    }

    void add(String id, String optionId, int quantity) {
        store.atomic(() -> {
            Cart cart = document(id);
            Option option = store.require(Option.class, optionId);
            Product product = store.require(Product.class, option.productId);
            CartLine line = cart.lines.getOrDefault(optionId, new CartLine());
            int total = line.quantity + quantity;
            validateStock(product, option, total);
            if (cart.lines.size() >= 100 && !cart.lines.containsKey(optionId)) {
                throw conflict("CART_LIMIT", "장바구니의 상품 종류는 최대 100개입니다.");
            }
            line.quantity = total;
            line.addedPrice = product.price;
            cart.lines.put(optionId, line);
            store.save(cart);
            return null;
        });
    }

    void update(String id, String optionId, CartController.UpdateItem input) {
        store.atomic(() -> {
            Cart cart = document(id);
            CartLine line = cart.lines.get(optionId);
            if (line == null) throw missing();
            if (input.quantity() != null) {
                int quantity = positiveQuantity(input.quantity());
                Option option = store.require(Option.class, optionId);
                Product product = store.require(Product.class, option.productId);
                validateStock(product, option, quantity);
                line.quantity = quantity;
            }
            if (input.selected() != null) line.selected = input.selected();
            store.save(cart);
            return null;
        });
    }

    void remove(String id, String optionId) {
        store.atomic(() -> {
            Cart cart = document(id);
            if (cart.lines.remove(optionId) != null) store.save(cart);
            return null;
        });
    }

    void selectAll(String id, boolean selected) {
        store.atomic(() -> {
            Cart cart = document(id);
            cart.lines.values().forEach(line -> line.selected = selected);
            if (!cart.lines.isEmpty()) store.save(cart);
            return null;
        });
    }

    boolean merge(String guestId, String customerId) {
        if (guestId == null || guestId.equals(customerId)) return false;
        return store.atomic(() -> {
            Cart guest = store.get(Cart.class, guestId);
            if (guest == null) return false;
            if (guest.mergedInto != null) return guest.mergedInto.equals(customerId);
            if (guest.lines.isEmpty()) return false;
            Cart customer = document(customerId);
            guest.lines.forEach((optionId, addition) -> {
                if (customer.lines.size() >= 100 && !customer.lines.containsKey(optionId)) return;
                CartLine existing = customer.lines.get(optionId);
                if (existing == null) {
                    addition.quantity = Math.min(99, addition.quantity);
                    customer.lines.put(optionId, addition);
                } else {
                    existing.quantity = (int) Math.min(99L, (long) existing.quantity + addition.quantity);
                    existing.selected = existing.selected || addition.selected;
                }
            });
            guest.lines.clear();
            guest.mergedInto = customerId;
            store.save(guest);
            store.save(customer);
            return true;
        });
    }

    CartView view(String id) {
        List<CartItem> items = new ArrayList<>();
        document(id).lines.forEach((optionId, line) -> {
            Option option = store.get(Option.class, optionId);
            Product product = option == null ? null : store.get(Product.class, option.productId);
            boolean visible = product != null && product.published;
            long price = visible ? product.price : line.addedPrice;
            int available = visible ? Math.min(99, option.available()) : 0;
            String status = !visible || !option.active ? "UNAVAILABLE"
                    : available == 0 ? "SOLD_OUT" : line.quantity > available ? "ADJUST_QUANTITY" : "AVAILABLE";
            items.add(new CartItem(optionId, visible ? product.id : null, visible ? product.name : "판매 종료 상품",
                    option == null ? null : option.color, option == null ? null : option.size,
                    !visible || product.images.isEmpty() ? null : product.images.getFirst().url(), line.quantity,
                    available, price, line.quantity * price, line.selected, status, price != line.addedPrice));
        });
        long amount = items.stream().filter(CartItem::selected).mapToLong(CartItem::amount).sum();
        return new CartView(items, amount, amount == 0 ? 0 : settings.shippingFee(),
                items.stream().mapToInt(CartItem::quantity).sum());
    }

    List<PurchaseLine> selected(String customerId) {
        Cart cart = document(customerId);
        List<PurchaseLine> lines = cart.lines.entrySet().stream().filter(entry -> entry.getValue().selected)
                .map(entry -> purchase(entry.getKey(), entry.getValue().id, entry.getValue().quantity)).toList();
        if (lines.isEmpty()) throw invalid("NO_SELECTED_ITEMS", "주문할 상품을 선택해 주세요.");
        return lines;
    }

    PurchaseLine purchase(String optionId, String lineId, int quantity) {
        Option option = store.require(Option.class, optionId);
        Product product = store.require(Product.class, option.productId);
        validateStock(product, option, quantity);
        return new PurchaseLine(lineId, product.id, option.id, product.name, option.color, option.size, quantity, product.price);
    }

    void removePurchased(Checkout checkout) {
        Cart cart = document(checkout.customerId);
        for (PurchaseLine purchased : checkout.lines) {
            CartLine current = cart.lines.get(purchased.optionId());
            if (current == null || !current.id.equals(purchased.cartLineId())) continue;
            current.quantity -= purchased.quantity();
            if (current.quantity <= 0) cart.lines.remove(purchased.optionId());
        }
        store.save(cart);
    }

    private void validateStock(Product product, Option option, int quantity) {
        if (!product.published || !option.active || quantity > Math.min(99, option.available())) {
            throw conflict("INSUFFICIENT_STOCK", "상품의 구매 가능 수량을 확인해 주세요.",
                    java.util.Map.of("optionId", option.id, "available", product.published ? Math.min(99, option.available()) : 0));
        }
    }
}
