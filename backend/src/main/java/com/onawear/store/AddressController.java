package com.onawear.store;

import java.time.Instant;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.servlet.http.HttpServletRequest;

import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import static com.onawear.store.ApiFailure.*;
import static com.onawear.store.Models.*;

@RestController
@RequestMapping("/api/me/addresses")
class AddressController {
    private final Store store;

    AddressController(Store store) {
        this.store = store;
    }

    record AddressInput(String label, String recipient, String phone, String postalCode, String address1,
                        String address2, Boolean isDefault) {}
    record AddressPatch(String label, String recipient, String phone, String postalCode, String address1,
                        String address2, Boolean isDefault) {}
    record AddressView(String id, String label, String recipient, String phone, String postalCode, String address1,
                       String address2, @JsonProperty("isDefault") boolean isDefault, Instant createdAt,
                       Instant updatedAt) {}

    @GetMapping
    List<AddressView> list(HttpServletRequest request) {
        String customerId = AuthController.actor(request);
        Query query = Query.query(Criteria.where("customerId").is(customerId))
                .with(Sort.by(Sort.Order.desc("isDefault"), Sort.Order.desc("createdAt"), Sort.Order.asc("_id")));
        return store.mongo.find(query, Address.class).stream().map(AddressController::view).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    AddressView create(@RequestBody AddressInput input, HttpServletRequest request) {
        String customerId = AuthController.actor(request);
        long count = store.mongo.count(Query.query(Criteria.where("customerId").is(customerId)), Address.class);
        if (count >= 10) throw conflict("ADDRESS_LIMIT", "배송지는 최대 10개까지 등록할 수 있습니다.");
        Address address = new Address();
        address.customerId = customerId;
        address.label = required(input == null ? null : input.label(), 40, "배송지 이름");
        address.recipient = required(input == null ? null : input.recipient(), 80, "받는 분");
        address.phone = required(input == null ? null : input.phone(), 40, "연락처");
        address.postalCode = required(input == null ? null : input.postalCode(), 20, "우편번호");
        address.address1 = required(input == null ? null : input.address1(), 200, "주소");
        address.address2 = optional(input == null ? null : input.address2(), 200, "상세 주소");
        boolean first = count == 0;
        address.isDefault = first || (input != null && Boolean.TRUE.equals(input.isDefault()));
        if (address.isDefault) unsetDefaults(customerId, null);
        store.insert(address);
        return view(address);
    }

    @PatchMapping("/{id}")
    AddressView update(@PathVariable String id, @RequestBody AddressPatch input, HttpServletRequest request) {
        String customerId = AuthController.actor(request);
        Address address = store.require(Address.class, id);
        if (!customerId.equals(address.customerId)) throw missing();
        if (input == null) throw invalid("INVALID_REQUEST", "배송지 정보를 확인해 주세요.");
        if (input.label() != null) address.label = required(input.label(), 40, "배송지 이름");
        if (input.recipient() != null) address.recipient = required(input.recipient(), 80, "받는 분");
        if (input.phone() != null) address.phone = required(input.phone(), 40, "연락처");
        if (input.postalCode() != null) address.postalCode = required(input.postalCode(), 20, "우편번호");
        if (input.address1() != null) address.address1 = required(input.address1(), 200, "주소");
        if (input.address2() != null) address.address2 = optional(input.address2(), 200, "상세 주소");
        if (input.isDefault() != null) {
            if (input.isDefault()) {
                unsetDefaults(customerId, id);
                address.isDefault = true;
            } else if (address.isDefault) {
                address.isDefault = false;
                promoteLatest(customerId, id);
            }
        }
        address.updatedAt = Instant.now();
        store.save(address);
        return view(address);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable String id, HttpServletRequest request) {
        String customerId = AuthController.actor(request);
        Address address = store.require(Address.class, id);
        if (!customerId.equals(address.customerId)) throw missing();
        store.mongo.remove(address);
        if (address.isDefault) promoteLatest(customerId, id);
    }

    private void unsetDefaults(String customerId, String exceptId) {
        Criteria criteria = Criteria.where("customerId").is(customerId).and("isDefault").is(true);
        if (exceptId != null) criteria.and("_id").ne(exceptId);
        store.mongo.updateMulti(Query.query(criteria), new Update().set("isDefault", false), Address.class);
    }

    private void promoteLatest(String customerId, String excludedId) {
        Query query = Query.query(Criteria.where("customerId").is(customerId).and("_id").ne(excludedId))
                .with(Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("_id"))).limit(1);
        List<Address> candidates = store.mongo.find(query, Address.class);
        if (!candidates.isEmpty()) {
            Address replacement = candidates.getFirst();
            replacement.isDefault = true;
            replacement.updatedAt = Instant.now();
            store.save(replacement);
        }
    }

    private static AddressView view(Address address) {
        return new AddressView(address.id, address.label, address.recipient, address.phone, address.postalCode,
                address.address1, address.address2, address.isDefault, address.createdAt, address.updatedAt);
    }
}
