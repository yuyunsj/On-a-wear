#!/usr/bin/env python3
"""Run an isolated set of HTTP smoke checks against the local Compose stack."""

import base64
import concurrent.futures
import hashlib
import hmac
import http.cookiejar
import json
import os
import re
import struct
import time
import uuid
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener, HTTPCookieProcessor, urlopen

API = os.environ.get("CHECK_API", "http://127.0.0.1:8080") + "/api"
MAIL = os.environ.get("CHECK_MAIL", "http://127.0.0.1:8025")
RUN = uuid.uuid4().hex[:10]
PASSWORD = "LocalSmokePassword@2026"


class Client:
    def __init__(self):
        self.opener = build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar()))
        self.token = None

    def csrf(self):
        self.token = self.call("GET", "/auth/csrf")["token"]

    def call(self, method, path, body=None, expected=200, csrf=True):
        headers = {}
        if method != "GET" and csrf:
            if self.token is None:
                self.csrf()
            headers["X-CSRF-TOKEN"] = self.token
        data = None
        if body is not None:
            data = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"
        request = Request(API + path, data=data, headers=headers, method=method)
        try:
            with self.opener.open(request, timeout=10) as response:
                status, content = response.status, response.read()
        except HTTPError as error:
            status, content = error.code, error.read()
        if status != expected:
            raise AssertionError(f"{method} {path}: expected {expected}, got {status} {content.decode()}")
        return json.loads(content) if content else None


def wait_until(read, ready, timeout=25):
    until = time.monotonic() + timeout
    last = None
    while time.monotonic() < until:
        try:
            last = read()
            if ready(last):
                return last
        except (URLError, OSError):
            pass
        time.sleep(0.4)
    raise AssertionError(f"Condition was not reached in {timeout}s: {last!r}")


def totp():
    secret = os.environ["STORE_ADMIN_TOTP_SECRET"].strip().upper()
    key = base64.b32decode(secret + "=" * (-len(secret) % 8))
    counter = struct.pack(">Q", int(time.time()) // 30)
    digest = hmac.new(key, counter, hashlib.sha1).digest()
    offset = digest[-1] & 15
    number = struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7FFFFFFF
    return f"{number % 1_000_000:06d}"


def register(client, email):
    client.call("POST", "/auth/signup", {
        "email": email, "name": "Smoke Customer", "password": PASSWORD,
        "passwordConfirmation": PASSWORD, "termsAccepted": True,
    }, expected=201)


def login(client, email, redirect="/mypage", password=PASSWORD):
    result = client.call("POST", "/auth/login", {"email": email, "password": password, "redirect": redirect})
    client.csrf()
    return result


def admin_login(client):
    secret_code = totp()
    client.call("POST", "/admin/auth/login", {
        "email": os.environ["STORE_ADMIN_EMAIL"], "password": os.environ["STORE_ADMIN_PASSWORD"],
    }, expected=202)
    client.call("GET", "/admin/orders", expected=401)
    client.call("POST", "/admin/auth/mfa/verify", {"code": secret_code})
    client.csrf()


def inventory(client, option_id):
    all_items = client.call("GET", "/admin/inventory?pageSize=100")["items"]
    return next(item for item in all_items if item["id"] == option_id)


def select_stock(admin, option, delta):
    return admin.call("POST", f"/admin/inventory/{option['id']}/adjustments", {
        "delta": delta, "reason": "Compose smoke", "version": option["version"],
    })


def shipping():
    return {
        "buyerName": "Smoke Customer", "buyerEmail": EMAIL, "buyerPhone": "01012345678",
        "destination": {"recipient": "Smoke Customer", "phone": "01012345678", "postcode": "06234",
                        "address": "서울시 테스트 주소", "detail": "2층"},
    }


def upload_image(admin):
    png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aYV0AAAAASUVORK5CYII=")
    return upload_asset(admin, "images", "product.png", "image/png", png)


def upload_asset(client, endpoint, name, media_type, content, expected=201):
    boundary = "onawear-" + RUN
    part = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{name}"\r\n'
        f"Content-Type: {media_type}\r\n\r\n"
    ).encode()
    if client.token is None:
        client.csrf()
    request = Request(API + f"/admin/{endpoint}", method="POST",
                      data=part + content + f"\r\n--{boundary}--\r\n".encode(),
                      headers={"Content-Type": f"multipart/form-data; boundary={boundary}", "X-CSRF-TOKEN": client.token})
    try:
        with client.opener.open(request, timeout=10) as response:
            status, body = response.status, json.load(response)
    except HTTPError as error:
        status, body = error.code, json.load(error)
    assert status == expected, (name, status, body)
    if status != 201:
        return body
    url = body["url"]
    with urlopen(API.removesuffix("/api") + url, timeout=5) as response:
        assert response.headers.get_content_type() == media_type and response.read() == content
    return url


def create_checkout(user):
    created = user.call("POST", "/checkouts", expected=201)
    return user.call("PATCH", f"/checkouts/{created['id']}", shipping())


def begin(user, checkout):
    return user.call("POST", f"/checkouts/{checkout['id']}/payment-attempts", {"quoteVersion": checkout["quoteVersion"]})


def demo(user, checkout_id, attempt_id, outcome):
    return user.call("POST", f"/demo/checkouts/{checkout_id}/payment-attempts/{attempt_id}/outcome", {"outcome": outcome})


def action(admin, request, step, **fields):
    return admin.call("POST", f"/admin/requests/{request['id']}/actions", {
        "version": request["version"], "action": step, **fields,
    })["request"]


def refund(admin, request, amount):
    path = f"/admin/requests/{request['id']}"
    data = {"version": request["version"], "expectedAmount": amount, "reason": "Smoke 검증"}
    admin.call("POST", path + "/refunds", data)
    admin.call("POST", path + "/refunds", data)
    result = wait_until(lambda: admin.call("GET", path), lambda value: value["request"]["status"] == "COMPLETED")
    assert result["refund"]["amount"] == amount


def mail_for(address):
    with urlopen(MAIL + "/api/v1/messages", timeout=5) as response:
        return [
            item for item in json.load(response)["messages"]
            if any(recipient["Address"] == address for recipient in item["To"])
        ]


def reset_password(user):
    user.call("POST", "/auth/password-reset-requests", {"email": EMAIL}, expected=202)
    mail = wait_until(
        lambda: next((message for message in mail_for(EMAIL) if message["Subject"] == "비밀번호 재설정"), None),
        bool,
    )
    with urlopen(MAIL + f"/api/v1/message/{mail['ID']}", timeout=5) as response:
        token = re.search(r"token=([\w-]+)", json.load(response)["Text"]).group(1)
    data = {"token": token, "password": PASSWORD + "new", "passwordConfirmation": PASSWORD + "new"}
    user.call("POST", "/auth/password-resets", data, expected=204)
    user.call("POST", "/auth/password-resets", data, expected=400)
    user.call("GET", "/me", expected=401)


def check_restock(admin, user, stranger, option, product_id, stranger_address):
    path = "/me/restock-alerts"
    data = {"optionId": option["id"]}
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as executor:
        list(executor.map(lambda _: user.call("POST", path, data, expected=204), range(3)))
    assert user.call("GET", path) == [{
        "optionId": option["id"], "productId": product_id, "name": f"Smoke 티셔츠 {RUN}",
        "color": option["color"], "size": option["size"], "available": 0,
    }]
    assert stranger.call("GET", path) == []
    stranger.call("POST", path, data, expected=204)
    stranger.call("DELETE", path + "/" + option["id"], expected=204)
    stranger.call("DELETE", path + "/" + option["id"], expected=204)

    adjusted = select_stock(admin, option, 2)

    def restock_mail(address):
        return [message for message in mail_for(address) if message["Subject"] == "재입고 알림"]

    mail = wait_until(lambda: restock_mail(EMAIL), bool)
    assert len(mail) == 1
    with urlopen(MAIL + f"/api/v1/message/{mail[0]['ID']}", timeout=5) as response:
        assert f"/products/{product_id}" in json.load(response)["Text"]
    wait_until(lambda: user.call("GET", path), lambda alerts: alerts == [])
    user.call("POST", path, data, expected=204)
    assert user.call("GET", path) == []
    select_stock(admin, adjusted, -2)
    assert restock_mail(stranger_address) == []
    assert len(restock_mail(EMAIL)) == 1
    print("PASS restock subscriptions, cancellation, deduplication and email delivery", flush=True)


def withdrawal_blocked(user):
    assert user.call("DELETE", "/me", {"password": PASSWORD}, expected=409)["code"] == "ACCOUNT_WITHDRAWAL_BLOCKED"
    assert user.call("GET", "/me")["email"] == EMAIL


EMAIL = f"smoke-{RUN}@example.test"


def main():
    health = os.environ.get("CHECK_HEALTH", API.removesuffix("/api") + "/actuator/health")
    wait_until(lambda: json.load(urlopen(health, timeout=3)), lambda body: body["status"] == "UP", 65)
    admin, user, stranger = Client(), Client(), Client()
    user.call("POST", "/auth/login", {"email": EMAIL, "password": PASSWORD}, expected=403, csrf=False)
    user.call("GET", "/me/restock-alerts", expected=401)
    admin_login(admin)

    category = "check-" + RUN
    admin.call("POST", "/admin/categories", {"id": category, "name": "검증 카테고리"}, expected=201)
    mime = "model/gltf-binary"
    glb = (Path(__file__).resolve().parents[2] / "frontend/public/models/top.glb").read_bytes()
    upload_asset(user, "models", "top.glb", mime, glb, expected=401)
    assert upload_asset(admin, "models", "bad.glb", mime, glb[:-4], expected=400)["code"] == "INVALID_GLB"
    model_url = upload_asset(admin, "models", "top.glb", mime, glb)
    product_data = {
        "code": f"PRODUCT-{RUN}", "name": f"Smoke 티셔츠 {RUN}", "categoryId": category,
        "brand": "Smoke Brand", "keywords": ["cotton"], "price": 10000,
        "images": [{"url": upload_image(admin), "wornSize": "M"}], "description": "테스트 상품",
        "material": "면", "care": "손세탁", "shippingInfo": "국내 배송", "published": True,
    }
    created = admin.call("POST", "/admin/products", {**product_data, "options": [
        {"code": f"BLACK-M-{RUN}", "color": "black", "size": "M"},
        {"code": f"WHITE-L-{RUN}", "color": "white", "size": "L"},
        {"code": f"VIOLET-XL-{RUN}", "color": f"violet-{RUN}", "size": "XL"},
        {"code": f"HIDDEN-XX-{RUN}", "color": f"hidden-{RUN}", "size": "XX", "active": False},
    ]}, expected=201)
    product_id = created["product"]["id"]
    assert created["product"]["originalPrice"] is None and created["product"]["modelUrl"] is None
    admin.call("GET", f"/products/{product_id}", expected=404)
    assert f"violet-{RUN}" not in user.call("GET", "/products/filters")["colors"]
    options = {option["color"]: option for option in created["options"]}
    black, white, violet = options["black"], options["white"], options[f"violet-{RUN}"]
    select_stock(admin, black, 10)
    select_stock(admin, white, 10)
    edit_data = {**product_data, "version": created["product"]["version"], "modelUrl": model_url}
    assert admin.call("PATCH", f"/admin/products/{product_id}", {**edit_data, "originalPrice": 9000},
                      expected=400)["code"] == "INVALID_ORIGINAL_PRICE"
    published = admin.call("PATCH", f"/admin/products/{product_id}", {**edit_data, "originalPrice": 19000})
    cleared = admin.call("PATCH", f"/admin/products/{product_id}", {
        **product_data, "version": published["product"]["version"], "originalPrice": None, "modelUrl": None,
    })
    assert cleared["product"]["originalPrice"] is None and cleared["product"]["modelUrl"] is None
    published = admin.call("PATCH", f"/admin/products/{product_id}", {
        **edit_data, "version": cleared["product"]["version"], "originalPrice": 19000,
    })
    filters = user.call("GET", "/products/filters")
    assert {"black", "white", violet["color"]} <= set(filters["colors"])
    assert f"hidden-{RUN}" not in filters["colors"] and {"M", "L", "XL"} <= set(filters["sizes"])
    assert len(filters["colors"]) == len(set(filters["colors"]))
    assert user.call("GET", f"/products?category={category}&color=black&size=L")["total"] == 0
    assert user.call("GET", f"/products?category={category}&color=black&size=M&inStock=true")["total"] == 1
    card = user.call("GET", f"/products?q={RUN}")["items"][0]
    assert card["id"] == product_id and card["originalPrice"] == 19000 and card["modelUrl"] == model_url
    assert user.call("GET", "/products?q=%20")["searchPrompt"]
    detail = user.call("GET", f"/products/{product_id}")
    assert detail["options"] and detail["product"]["originalPrice"] == 19000
    assert detail["product"]["modelUrl"] == model_url
    recommended = user.call("GET", "/recommendations/home")[0]
    assert recommended["id"] == product_id and recommended["originalPrice"] == 19000
    assert recommended["modelUrl"] == model_url
    print("PASS catalog filters, original price and validated GLB across list, detail and recommendations", flush=True)

    user.call("POST", "/cart/items", {"optionId": black["id"], "quantity": 3})
    register(user, EMAIL)
    assert login(user, EMAIL, "/checkout")["redirect"] == "/cart"
    assert user.call("GET", "/cart")["items"][0]["quantity"] == 3
    login(user, EMAIL)
    assert user.call("GET", "/cart")["items"][0]["quantity"] == 3

    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as executor:
        created_checkouts = list(executor.map(lambda _: user.call("POST", "/checkouts", expected=201), range(3)))
    assert len({item["id"] for item in created_checkouts}) == 1
    checkout = create_checkout(user)
    assert checkout["id"] == created_checkouts[0]["id"]
    changed_product = admin.call("PATCH", f"/admin/products/{product_id}",
                                 {**product_data, "price": 11000, "version": published["product"]["version"]})
    assert changed_product["product"]["originalPrice"] == 19000
    assert changed_product["product"]["modelUrl"] == model_url
    changed = user.call("POST", f"/checkouts/{checkout['id']}/payment-attempts",
                        {"quoteVersion": checkout["quoteVersion"]}, expected=409)
    assert changed["code"] == "QUOTE_CHANGED"
    checkout = user.call("GET", f"/checkouts/{checkout['id']}")
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as executor:
        attempts = list(executor.map(lambda _: begin(user, checkout), range(3)))
    assert len({attempt["attemptId"] for attempt in attempts}) == 1
    pending = attempts[0]
    assert inventory(admin, black["id"])["reserved"] == 3
    withdrawal_blocked(user)
    demo(user, checkout["id"], pending["attemptId"], "FAILED")
    assert inventory(admin, black["id"])["reserved"] == 0
    pending = begin(user, checkout)
    result = demo(user, checkout["id"], pending["attemptId"], "APPROVED")
    order_id = result["orderId"]
    assert result["status"] == "APPROVED" and order_id
    withdrawal_blocked(user)
    assert demo(user, checkout["id"], pending["attemptId"], "APPROVED")["orderId"] == order_id
    assert inventory(admin, black["id"])["stock"] == 7
    assert user.call("GET", "/cart")["count"] == 0

    stranger_address = f"other-{RUN}@example.test"
    register(stranger, stranger_address)
    login(stranger, stranger_address)
    stranger.call("GET", f"/me/orders/{order_id}", expected=404)
    stranger.call("GET", f"/checkouts/{checkout['id']}", expected=404)
    stranger.call("GET", "/admin/orders", expected=403)
    check_restock(admin, user, stranger, violet, product_id, stranger_address)
    print("PASS CSRF, MFA, owner checks, cart merge, price revalidation and idempotent payments", flush=True)

    order_path = f"/me/orders/{order_id}"
    admin_path = f"/admin/orders/{order_id}"
    original = user.call("GET", order_path)["lines"][0]
    admin.call("POST", admin_path + "/actions", {"action": "prepare"})
    admin.call("PATCH", admin_path + "/shipment", {"carrier": "Smoke Courier", "trackingNumber": "ORIGINAL"})
    cancel = user.call("POST", order_path + "/requests", {
        "type": "CANCEL", "reason": "부분 취소", "lines": [{"orderLineId": original["id"], "quantity": 1}],
    }, expected=201)
    assert admin.call("POST", admin_path + "/actions", {"action": "ship"}, expected=409)["code"] == "SHIPMENT_HELD"
    admin_cancel = action(admin, admin.call("GET", f"/admin/requests/{cancel['id']}")["request"], "approve")
    refund(admin, admin_cancel, 11000)
    assert inventory(admin, black["id"])["stock"] == 8
    admin.call("POST", admin_path + "/actions", {"action": "ship"})
    withdrawal_blocked(user)
    admin.call("POST", admin_path + "/actions", {"action": "complete-delivery"})

    exchange_data = {"type": "EXCHANGE", "reason": "사이즈 변경", "lines": [
        {"orderLineId": original["id"], "quantity": 1, "replacementOptionId": white["id"]},
    ]}
    assert user.call("POST", order_path + "/requests/preview", exchange_data)["refundAmount"] == 0
    exchange = user.call("POST", order_path + "/requests", exchange_data, expected=201)
    withdrawal_blocked(user)
    request = action(admin, admin.call("GET", f"/admin/requests/{exchange['id']}")["request"], "approve")
    assert inventory(admin, white["id"])["reserved"] == 1
    request = action(admin, request, "register-pickup", tracking={"carrier": "Smoke Courier", "trackingNumber": "PICKUP"})
    request = action(admin, request, "receive")
    request = action(admin, request, "inspect", inspections=[{"orderLineId": original["id"], "approved": 1, "resellable": 1}])
    request = action(admin, request, "ship-replacement", tracking={"carrier": "Smoke Courier", "trackingNumber": "EXCHANGE"})
    assert inventory(admin, black["id"])["stock"] == 9
    assert inventory(admin, white["id"])["reserved"] == 0
    action(admin, request, "complete-exchange")

    replacement = user.call("GET", order_path)["lines"][-1]
    returned = user.call("POST", order_path + "/requests", {
        "type": "RETURN", "reason": "핏", "lines": [{"orderLineId": replacement["id"], "quantity": 1}],
    }, expected=201)
    user.call("POST", order_path + "/requests", {
        "type": "RETURN", "reason": "핏", "lines": [{"orderLineId": replacement["id"], "quantity": 1}],
    }, expected=409)
    request = action(admin, admin.call("GET", f"/admin/requests/{returned['id']}")["request"], "approve")
    request = action(admin, request, "receive")
    request = action(admin, request, "inspect", inspections=[{"orderLineId": replacement["id"], "approved": 1, "resellable": 0}])
    refund(admin, request, 8000)
    assert user.call("GET", order_path)["refunded"] == 19000
    assert inventory(admin, white["id"])["stock"] == 9
    print("PASS partial cancellation, shipping hold, exchange, return, and refund ledger", flush=True)

    user.call("POST", "/cart/items", {"optionId": black["id"], "quantity": 2})
    second_checkout = create_checkout(user)
    pending = begin(user, second_checkout)
    second_order = demo(user, second_checkout["id"], pending["attemptId"], "APPROVED")["orderId"]
    second_path = f"/me/orders/{second_order}"
    second_line = user.call("GET", second_path)["lines"][0]["id"]
    cancel_payload = {"type": "CANCEL", "reason": "전체 취소",
                      "lines": [{"orderLineId": second_line, "quantity": 1}]}
    for expected_refund in (11000, 14000):
        cancel_request = user.call("POST", second_path + "/requests", cancel_payload, expected=201)
        approved = action(admin, admin.call("GET", f"/admin/requests/{cancel_request['id']}")["request"], "approve")
        refund(admin, approved, expected_refund)
    cancelled = user.call("GET", second_path)
    assert cancelled["status"] == "CANCELLED" and cancelled["refunded"] == cancelled["total"]
    print("PASS full cancellation across requests with shipping refunded once", flush=True)

    reset_password(user)
    order_mails = [message for message in mail_for(EMAIL) if message["Subject"] == "주문·결제 완료"]
    assert len(order_mails) == 2
    print("PASS asynchronous email and one-time password reset", flush=True)

    login(user, EMAIL, password=PASSWORD + "new")
    user.call("DELETE", "/me", {"password": PASSWORD + "new"}, expected=204)
    user.call("GET", "/me", expected=401)
    print("PASS withdrawal blocked while payment, order or request is active and succeeds after completion", flush=True)


if __name__ == "__main__":
    main()
