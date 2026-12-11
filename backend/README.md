# On-a-wear 백엔드

Java 21과 Spring Boot 백엔드, MongoDB 단일 노드 복제 세트, Mailpit 테스트 메일함을 Docker Compose로 실행한다. MongoDB와 상품 이미지에는 이름 있는 Docker 볼륨을 사용한다.

## 로컬 실행

기본 설정으로 시작하려면 저장소 루트에서 실행한다.

```sh
docker compose up --build -d
curl -fsS http://localhost:8080/actuator/health
docker compose logs -f backend
```

- API의 기본 주소는 [http://localhost:8080/api](http://localhost:8080/api)다.
- [Mailpit](http://localhost:8025)에서 주문·배송·신청 알림과 비밀번호 재설정 메일을 확인할 수 있다.
- Colima에서 다른 Docker 컨텍스트가 활성화돼 있으면 `docker --context colima compose`를 사용한다.
- 실제 API에 연결하려면 `frontend/`에서 `npm run dev:server`를 실행한다.

## 환경 변수

공유 설정 예시는 저장소 루트의 [`.env.example`](../.env.example)에 있다. 기본값을 바꾸거나 관리자 로그인을 사용하려면 이 파일을 `compose.yaml`과 같은 위치에 `.env`로 복사해 값을 채운다. Docker Compose는 루트의 `.env`나 실행한 셸의 환경변수에서 실제 값을 읽는다. 비밀값이 든 `.env`와 로컬 환경 파일은 Git에서 제외된다.

| 이름 | 로컬 기본값 | 용도 |
| --- | --- | --- |
| `BACKEND_PORT` | `8080` | Docker 백엔드 공개 포트와 Vite의 `/api` 프록시 |
| `MAIL_PORT` | `8025` | Mailpit 웹 화면 포트 |
| `STORE_PUBLIC_URL` | `http://localhost:5173` | 주문·비밀번호 재설정 이메일에 들어가는 프런트엔드 주소 |
| `STORE_SHIPPING_FEE`, `STORE_RETURN_FEE` | 각각 `3000` | 원 단위 기본 배송비와 반품 회수비 |
| `STORE_ADMIN_EMAIL`, `STORE_ADMIN_PASSWORD`, `STORE_ADMIN_TOTP_SECRET` | 비어 있음 | 첫 관리자 계정 생성 |

### 관리자 계정

첫 관리자 계정을 만들려면 루트의 `.env`에 아래 세 값을 모두 지정한다.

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

## GitHub Actions 검증

GitHub 저장소에서 **Settings → Environments → compose-test**를 열어 검증용 값을 관리한다. 이 환경은 `main` 브랜치에 연결되어 있다.

| 저장 위치 | 이름 | 용도 |
| --- | --- | --- |
| Environment secrets | `STORE_ADMIN_PASSWORD`, `STORE_ADMIN_TOTP_SECRET` | Docker에서 생성하는 검증용 관리자의 비밀번호와 TOTP 키 |
| Environment variables | `STORE_ADMIN_EMAIL` | 검증용 관리자 이메일 |
| Environment variables | `BACKEND_PORT`, `MAIL_PORT` | GitHub 러너에서 통합 테스트가 접속할 포트 |

[Docker Compose 워크플로](../.github/workflows/docker-compose.yml)는 `secrets`와 `vars`에서 값을 읽어 실행 단계의 환경변수로 전달한다. GitHub 러너에서 백엔드·MongoDB·Mailpit을 띄우고 [스모크 테스트](scripts/smoke.py)를 실행한 뒤 테스트 컨테이너와 볼륨을 정리한다.

`main`에 워크플로, 백엔드 또는 Compose 설정 변경을 푸시하면 실행된다. 수동으로 실행하려면 GitHub의 **Actions → Docker Compose smoke test → Run workflow**에서 `main`을 선택한다. 이 환경의 자격증명은 통합 테스트 전용이며, 운영 비밀값은 배포 대상의 환경에서 관리한다.

## 운영 Docker 배포

[운영 배포 워크플로](../.github/workflows/deploy-production.yml)는 GitHub의 `production` 환경을 사용한다. **Actions → Deploy production backend → Run workflow**에서 `main`을 선택하면 SSH로 Linux Docker 서버에 [운영 Compose 설정](../compose.production.yaml)과 실행 환경변수를 전달한다. 서버는 백엔드 이미지를 빌드하고 상태 확인을 통과한 버전을 활성화한다. 시작에 실패하면 이전에 활성화한 버전으로 복구를 시도한다.

배포 계정은 Docker와 Docker Compose 2.30 이상을 실행할 수 있어야 한다. 백엔드는 서버의 루프백 포트에 열리며, 운영 사이트의 HTTPS 프록시에서 `/api` 요청을 그 포트로 전달한다. 운영 MongoDB 복제 세트와 SMTP 서비스의 주소는 GitHub 환경에서 지정한다. [Docker Compose 환경변수 문서](https://docs.docker.com/compose/how-tos/environment-variables/set-environment-variables/)

GitHub의 **Settings → Environments → production**에 다음 값을 둔다.

| 저장 위치 | 필요할 때 | 이름과 값 |
| --- | --- | --- |
| Variables | 배포 | `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KNOWN_HOSTS` (서버 관리자가 확인한 OpenSSH 호스트 키 항목) |
| Variables | 배포 | `STORE_PUBLIC_URL` (운영 HTTPS 주소), `SPRING_MAIL_HOST`, `STORE_MAIL_FROM` |
| Secrets | 배포 | `DEPLOY_SSH_PRIVATE_KEY` (배포 계정 키), `SPRING_DATA_MONGODB_URI` |
| Variables | 포트·프로토콜 변경 | `DEPLOY_SSH_PORT` (기본 22), `BACKEND_PORT` (기본 8080), `SPRING_MAIL_PORT` (기본 587), `SPRING_MAIL_PROTOCOL` (기본 `smtp`와 STARTTLS, TLS 전용 서비스는 `smtps`와 해당 포트) |
| Secrets | SMTP 인증 | `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD` |
| Variables와 Secrets | 첫 운영 관리자 생성 | Variables에 `STORE_ADMIN_EMAIL`, Secrets에 `STORE_ADMIN_PASSWORD`, `STORE_ADMIN_TOTP_SECRET` |
| Variables | 운영 정책 변경 | `STORE_SUPPORT_EMAIL`, `STORE_SHIPPING_FEE`, `STORE_RETURN_FEE` |

`STORE_DEMO_PAYMENT=false`와 `STORE_SECURE_COOKIE=true`는 운영 Variables에 설정한다. 현재 백엔드의 결제대행사 연동은 개발 시뮬레이터까지 구현되어 있으므로 운영에서 실결제를 열려면 PG 연동이 필요하다.

배포 성공 후 서버의 `~/.local/share/onawear-production/current`에서 현재 배포를 확인할 수 있다. 실행에 쓰는 비밀값은 배포 계정만 읽을 수 있는 `.env.production.local`에 저장된다. 일반 `git clone`과 `docker compose up`은 개발 구성을 실행한다. 새 운영 서버에 값을 자동으로 전달하려면 GitHub Actions 배포를 실행해야 한다.

```sh
cd ~/.local/share/onawear-production/current
docker compose -p onawear-production -f compose.production.yaml ps
```

## API

경로 앞에 `/api`를 붙인다. 변경 요청 전에 `GET /auth/csrf`에서 토큰을 읽고 같은 세션 쿠키와 함께 응답의 `headerName` 헤더에 `token` 값을 보낸다. 실패 응답의 `code`로 분기할 수 있으며 가격·재고·버전 충돌은 HTTP 409를 반환한다.

| 영역 | 엔드포인트 |
| --- | --- |
| 회원 | `POST /auth/signup`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/password-reset-requests`, `POST /auth/password-resets`, `GET/PATCH/DELETE /me` |
| 공개 상품 | `GET /categories`, `GET /campaigns/{slug}`, `GET /products`, `GET /products/filters`, `GET /products/{id}`, `GET /recommendations/home`, `GET /products/{id}/recommendations`, `GET /support` |
| 장바구니 | `GET /cart`, `POST /cart/items`, `PATCH/DELETE /cart/items/{optionId}`, `PATCH /cart/selection` |
| 주문·결제 | `POST /checkouts`, `GET/PATCH /checkouts/{id}`, `POST /checkouts/{id}/payment-attempts`, `POST /checkouts/{id}/payment-attempts/{attemptId}/confirm`, `GET /checkouts/{id}/payment-status`, `GET /me/orders`, `GET /me/orders/{id}` |
| 사후 신청 | `GET /me/orders/{id}/request-eligibility`, `POST /me/orders/{id}/requests/preview`, `GET/POST /me/orders/{id}/requests`, `GET /me/orders/{id}/requests/{requestId}` |
| 재입고 알림 | `GET/POST /me/restock-alerts`, `DELETE /me/restock-alerts/{optionId}` |
| 관리자 인증 | `POST /admin/auth/login`, `POST /admin/auth/mfa/verify`, `POST /admin/auth/logout` |
| 관리자 상품 | `POST /admin/categories`, `PUT /admin/campaigns/{slug}`, `GET/POST /admin/products`, `GET/PATCH /admin/products/{id}`, `POST /admin/images`, `POST /admin/models` (둘 다 multipart `file`), `GET /admin/inventory`, `GET/POST /admin/inventory/{optionId}/adjustments` |
| 관리자 배송 | `GET /admin/orders`, `GET /admin/orders/{id}`, `PATCH /admin/orders/{id}/shipment`, `POST /admin/orders/{id}/actions` |
| 관리자 신청 | `GET /admin/requests`, `GET /admin/requests/{id}`, `POST /admin/orders/{id}/requests`, `POST /admin/requests/{id}/actions`, `POST /admin/requests/{id}/refunds`, `POST /admin/refunds/{id}/retry` |

`GET /products`는 `q`, `category`, `campaign`, `minPrice`, `maxPrice`, `color`, `size`, `inStock`, `sort`, `page`, `pageSize`를 받는다. 정렬값은 `newest`, `relevance`, `price-asc`, `price-desc`다. 페이지는 1부터 시작한다.

- `GET /products/filters`는 공개 상품의 활성 옵션에서 고유한 색상과 사이즈를 `{ colors, sizes }`로 반환한다.
- `originalPrice`는 판매가 이상으로 입력한다. 장바구니와 결제에는 `price`를 사용한다. 카드·추천·상세에서 `originalPrice`와 `modelUrl`은 설정하지 않으면 `null`이다. 수정에서 필드를 생략하면 기존 값을 유지하고 `null`을 보내면 지운다.
- `POST /admin/models`는 외부 파일에 의존하지 않는 최대 25MB GLB 2.0 파일을 받아 `{ url }`을 반환한다. 상품의 `modelUrl`에 그 주소를 지정한다. 모델은 이미지 볼륨에 저장하고 `GET /models/{name}`으로 제공한다.
- 품절 옵션 알림은 `POST /me/restock-alerts`에 `{optionId}`를 보내 신청한다. 같은 옵션의 반복 신청과 이미 구매 가능한 옵션의 신청은 204를 반환한다. 품절이 해소되면 이메일을 발송하고 발송 성공 후 신청을 제거한다.
- `DELETE /me`는 결제 확인 중인 건, 배송이 끝나지 않은 주문 또는 처리 중인 취소·교환·반품이 있으면 `409 ACCOUNT_WITHDRAWAL_BLOCKED`를 반환한다.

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
| `restock_alerts` | 회원·옵션별 품절 알림 신청과 이메일 작업 상태 |
| `order_requests`, `refunds`, `audit_events` | 접수·회수·검수·교환 출고, 환불 기록, 상태 변경 이력 |
| `jobs`, `demo_transactions` | 재시도 가능한 작업 큐와 로컬 결제 시뮬레이터의 거래 결과 |

결제 확정과 재고 차감, 환불 확정과 재입고, 취소 접수와 출고 보류는 각각 MongoDB 트랜잭션으로 묶인다. 주문당 확정 결제는 한 번 기록되며, 결제와 환불을 재조회하는 작업은 기존 식별자로 반복 실행할 수 있다.

## 운영 전 연결할 항목

현재 결제 승인·환불은 로컬 시뮬레이터가 처리한다. 실결제에는 선정된 PG의 승인·취소 API와 인증된 콜백을 `PaymentGateway`에 연결해야 한다. 메일은 SMTP로 전송하고 로컬에서는 Mailpit으로 수신한다. 상품 이미지는 Docker 이미지 볼륨에 저장하며, 운영 이미지 스토리지는 배포 시 결정한다.

로컬 환불 정책은 전체 출고 전 취소 시 기본 배송비를 한 번 환급하고, 반품 시 설정한 회수비를 품목 환불액 한도 안에서 공제한다. 검수 시 관리자가 사유와 함께 반품비를 면제할 수 있다. 배송비, 반품비, 배송·신청 안내 문구, 개인정보 파기 기준은 운영 정책에 맞춰 확정한다.
