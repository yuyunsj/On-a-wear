# On-a-wear API 메모 (프론트)

> 기준은 백엔드 코드와 [backend/README.md](../../backend/README.md)입니다. 여기에는 프론트에서 주의할 점과 요청 중인 항목만 적습니다.

## 공통

- 경로는 `/api`로 시작합니다. 인증은 서버 세션 쿠키입니다.
- 변경 요청 전에 `GET /api/auth/csrf`의 `headerName` 헤더에 `token`을 담아 보냅니다.
- 오류 본문은 `{ code, message, details }`입니다. 401·403은 `code`만 옵니다.
- 페이지는 1부터이며 프론트는 `pageSize=12`로 요청합니다.

## 둘러보기

| 요청 | 응답 |
| --- | --- |
| `GET /api/categories` | `[{ id, name }]` |
| `GET /api/products` | `{ items: [{ id, name, price, image, soldOut }], page, size, total, searchPrompt }` |
| `GET /api/products/{id}` | `{ product, options: [{ id, color, size, available, active }] }` |
| `GET /api/recommendations/home` | 카드 배열 (최대 8개, 프론트는 4개 사용) |
| `GET /api/products/{id}/recommendations` | 카드 배열 |

- `sort`: `newest`, `relevance`, `price-asc`, `price-desc`
- `color`, `size`는 하나씩만 받습니다.
- `image`는 사진이 없으면 빈 문자열입니다.

## 백엔드에 요청 중

| 항목 | 내용 | 반영 전 동작 |
| --- | --- | --- |
| 3D 모델 | 카드와 상품 상세에 `modelUrl`(GLB 주소, 없으면 `null`), 관리자 GLB 업로드 | 가짜 서버에서만 3D 표시 |
| 필터 목록 | `GET /api/products/filters` → `{ colors, sizes }` (경로와 형식은 백엔드가 정하면 맞춤) | 가짜 서버에서만 제공 |

## 백엔드에 추가로 필요한 것: 할인

- 상품과 상품 목록 응답에 `originalPrice`(정가, 없으면 null)를 추가한다. `price`는 지금처럼 실제 판매가이며 장바구니·주문 금액 계산은 바뀌지 않는다.
- 관리자 상품 등록·수정에서 정가를 입력할 수 있어야 한다.

## 환경변수

- `frontend/.env.example`을 `.env`로 복사해 쓴다. `.env`는 커밋하지 않는다.
- `/api` 요청은 기본으로 `http://127.0.0.1:8080`에 보낸다. 포트는 저장소 루트 `.env`의 `BACKEND_PORT`를 따른다.
- `BACKEND_URL`: 백엔드가 다른 곳에 있을 때만 `frontend/.env`에 적는다. 적으면 `BACKEND_PORT`보다 우선한다.
- `VITE_`로 시작하는 값은 브라우저에 그대로 공개되므로 비밀번호나 키를 넣지 않는다.

## 회원·마이페이지

- 가짜 서버의 예시 계정은 `src/mocks/account.ts`에 있다. 재설정 메일 대신 링크를 브라우저 콘솔에 찍는다.
- 백엔드의 `DELETE /me`는 진행 중인 주문이 있어도 탈퇴된다. 명세(S08)대로 막으려면 백엔드에서 확인해야 한다.

## 백엔드에 추가로 필요한 것: 재입고 알림

- `GET /api/me/restock-alerts` → `[{optionId, productId, name, color, size, available}]`
- `POST /api/me/restock-alerts` 본문 `{optionId}` → 204. 같은 옵션을 다시 보내도 204.
- `DELETE /api/me/restock-alerts/{optionId}` → 204
- 품절 옵션의 재고가 다시 생기면 신청자에게 메일을 보내고 신청을 지운다. 상품 주소는 `{STORE_PUBLIC_URL}/products/{productId}`.
- 구현 전에는 화면에 "아직 알림을 신청할 수 없어요"가 보인다.
