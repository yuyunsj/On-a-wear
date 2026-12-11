# On-a-wear 백엔드

Java 21과 Spring Boot 백엔드, MongoDB 단일 노드 복제 세트, Mailpit 테스트 메일함을 Docker Compose로 실행한다. MongoDB와 상품 이미지에는 이름 있는 Docker 볼륨을 사용한다.

## 로컬 실행

저장소 루트에서 실행한다.

```sh
docker compose up --build -d
curl -fsS http://localhost:8080/actuator/health
docker compose logs -f backend
```

- API의 기본 주소는 [http://localhost:8080/api](http://localhost:8080/api)다.
- [Mailpit](http://localhost:8025)에서 주문·배송·신청 알림과 비밀번호 재설정 메일을 확인할 수 있다.
- Colima에서 다른 Docker 컨텍스트가 활성화돼 있으면 `docker --context colima compose`를 사용한다.
- `BACKEND_PORT`, `MAIL_PORT`, `STORE_PUBLIC_URL`은 루트의 `.env`에서 변경할 수 있다. 프런트엔드 개발 서버에서는 `/api`를 백엔드로 프록시하고 이메일 링크의 주소를 `STORE_PUBLIC_URL`에 지정한다.

## 관리자 계정

첫 관리자 계정을 만드는 데 필요한 값을 루트의 `.env`에 지정한다.

```dotenv
STORE_ADMIN_EMAIL=admin@example.test
STORE_ADMIN_PASSWORD=
STORE_ADMIN_TOTP_SECRET=
```

비밀번호를 10자 이상으로 설정한다. 다음 명령으로 Base32 TOTP 키를 하나 생성하고 인증 앱과 `.env`에 같은 값을 등록한다.

```sh
python3 -c 'import base64, secrets; print(base64.b32encode(secrets.token_bytes(20)).decode())'
docker compose up -d backend
```

관리자 로그인은 비밀번호 확인 뒤 6자리 TOTP 확인을 거친다. 시작 시 이미 등록된 이메일의 인증 정보는 그대로 유지된다. 로컬 테스트 메일함과 결제 시뮬레이터를 포함하는 Compose는 개발용 구성이다.

## API

경로 앞에 `/api`를 붙인다. 변경 요청 전에 `GET /auth/csrf`에서 토큰을 읽고 같은 세션 쿠키와 함께 응답의 `headerName` 헤더에 `token` 값을 보낸다. 실패 응답의 `code`로 분기할 수 있으며 가격·재고·버전 충돌은 HTTP 409를 반환한다.

| 영역 | 엔드포인트 |
| --- | --- |
| 회원 | `POST /auth/signup`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/password-reset-requests`, `POST /auth/password-resets`, `GET/PATCH/DELETE /me` |
| 공개 상품 | `GET /categories`, `GET /campaigns/{slug}`, `GET /products`, `GET /products/{id}`, `GET /recommendations/home`, `GET /products/{id}/recommendations`, `GET /support` |
| 장바구니 | `GET /cart`, `POST /cart/items`, `PATCH/DELETE /cart/items/{optionId}`, `PATCH /cart/selection` |
| 주문·결제 | `POST /checkouts`, `GET/PATCH /checkouts/{id}`, `POST /checkouts/{id}/payment-attempts`, `POST /checkouts/{id}/payment-attempts/{attemptId}/confirm`, `GET /checkouts/{id}/payment-status`, `GET /me/orders`, `GET /me/orders/{id}` |
| 사후 신청 | `GET /me/orders/{id}/request-eligibility`, `POST /me/orders/{id}/requests/preview`, `GET/POST /me/orders/{id}/requests`, `GET /me/orders/{id}/requests/{requestId}` |
| 관리자 인증 | `POST /admin/auth/login`, `POST /admin/auth/mfa/verify`, `POST /admin/auth/logout` |
| 관리자 상품 | `POST /admin/categories`, `PUT /admin/campaigns/{slug}`, `GET/POST /admin/products`, `GET/PATCH /admin/products/{id}`, `POST /admin/images` (multipart `file`), `GET /admin/inventory`, `GET/POST /admin/inventory/{optionId}/adjustments` |
| 관리자 배송 | `GET /admin/orders`, `GET /admin/orders/{id}`, `PATCH /admin/orders/{id}/shipment`, `POST /admin/orders/{id}/actions` |
| 관리자 신청 | `GET /admin/requests`, `GET /admin/requests/{id}`, `POST /admin/orders/{id}/requests`, `POST /admin/requests/{id}/actions`, `POST /admin/requests/{id}/refunds`, `POST /admin/refunds/{id}/retry` |

`GET /products`는 `q`, `category`, `campaign`, `minPrice`, `maxPrice`, `color`, `size`, `inStock`, `sort`, `page`, `pageSize`를 받는다. 정렬값은 `newest`, `relevance`, `price-asc`, `price-desc`다. 페이지는 1부터 시작한다.

### 주문·환불 테스트

1. 관리자 API로 카테고리와 비공개 상품을 만들고 옵션 재고를 등록한다. 상품 수정에서 현재 `version`과 `published: true`를 보내 공개한다.
2. 회원 장바구니에 상품을 담고 `POST /checkouts`로 주문서를 만든다. `PATCH /checkouts/{id}`에 주문자와 배송지를 입력한다.
3. 갱신된 `quoteVersion`을 `POST /checkouts/{id}/payment-attempts`에 보낸다. 반환된 주문서 ID와 시도 ID로 `POST /demo/checkouts/{id}/payment-attempts/{attemptId}/outcome`을 호출한다. 본문 `{"outcome":"APPROVED"}`로 승인하며 `FAILED`, `CANCELLED`도 테스트할 수 있다.
4. 관리자 주문 동작은 `prepare`, `ship`, `complete-delivery`다. 출고 전에 운송장을 저장한다.
5. 신청 유형은 `CANCEL`, `EXCHANGE`, `RETURN`이다. 관리자 신청 동작은 `approve`, `reject`, `register-pickup`, `receive`, `inspect`, `ship-replacement`, `complete-exchange`, `register-send-back`, `update-notes`다. 변경 요청은 최신 `version`을 보내고, 환불 확정은 `expectedAmount`를 함께 보낸다.

Docker에서 위 흐름을 재현하는 [스모크 테스트](scripts/smoke.py)가 있다. 비어 있는 테스트 볼륨에서 관리자 환경 변수를 설정한 뒤 `python3 backend/scripts/smoke.py`로 실행한다. 테스트는 기본 배송비와 반품비가 각각 3,000원인 구성을 사용하고 검증용 상품·계정을 생성한다. 별도 포트에서 실행한 경우 `CHECK_API`와 `CHECK_MAIL`을 지정한다.

## MongoDB 데이터

| 컬렉션 | 기록하는 데이터 |
| --- | --- |
| `users`, `admin_accounts`, `password_reset_tokens` | 고객·관리자 계정, 세션 무효화 버전, 만료되는 재설정 토큰 해시 |
| `categories`, `campaigns`, `products`, `product_options` | 카탈로그, 옵션별 장부·예약 수량, 상품·옵션 변경 버전 |
| `carts`, `checkouts`, `payment_attempts`, `orders` | 장바구니와 병합 기록, 주문 견적, 결제 시도, 주문 확정 당시의 상품·가격·배송 정보 |
| `stock_reservations`, `inventory_movements` | 결제·교환 예약과 재고 변경 이력 |
| `order_requests`, `refunds`, `audit_events` | 접수·회수·검수·교환 출고, 환불 기록, 상태 변경 이력 |
| `jobs`, `demo_transactions` | 재시도 가능한 작업 큐와 로컬 결제 시뮬레이터의 거래 결과 |

결제 확정과 재고 차감, 환불 확정과 재입고, 취소 접수와 출고 보류는 각각 MongoDB 트랜잭션으로 묶인다. 주문당 확정 결제는 한 번 기록되며, 결제와 환불을 재조회하는 작업은 기존 식별자로 반복 실행할 수 있다.

## 운영 전 연결할 항목

현재 결제 승인·환불은 로컬 시뮬레이터가 처리한다. 실결제에는 선정된 PG의 승인·취소 API와 인증된 콜백을 `PaymentGateway`에 연결해야 한다. 메일은 SMTP로 전송하고 로컬에서는 Mailpit으로 수신한다. 상품 이미지는 Docker 이미지 볼륨에 저장하며, 운영 이미지 스토리지는 배포 시 결정한다.

로컬 환불 정책은 전체 출고 전 취소 시 기본 배송비를 한 번 환급하고, 반품 시 설정한 회수비를 품목 환불액 한도 안에서 공제한다. 검수 시 관리자가 사유와 함께 반품비를 면제할 수 있다. 배송비, 반품비, 배송·신청 안내 문구, 개인정보 파기 기준은 운영 정책에 맞춰 확정한다.
