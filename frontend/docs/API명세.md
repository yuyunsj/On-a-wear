# On-a-wear API 메모 (프론트)

> 기준은 백엔드 코드와 [backend/README.md](../../backend/README.md)입니다. 여기에는 프론트에서 주의할 요청·응답 규격을 적습니다.

## 공통

- 경로는 `/api`로 시작합니다. 인증은 서버 세션 쿠키입니다.
- 변경 요청 전에 `GET /api/auth/csrf`의 `headerName` 헤더에 `token`을 담아 보냅니다.
- 오류 본문은 `{ code, message, details }`입니다. 401·403은 `code`만 옵니다.
- 페이지는 1부터이며 프론트는 `pageSize=12`로 요청합니다.

## 둘러보기

| 요청 | 응답 |
| --- | --- |
| `GET /api/categories` | `[{ id, name }]` |
| `GET /api/products` | `{ items: [{ id, name, price, originalPrice, image, soldOut, modelUrl }], page, size, total, searchPrompt }` |
| `GET /api/products/filters` | 공개 상품의 활성 옵션에서 중복을 제거한 `{ colors, sizes }` |
| `GET /api/products/{id}` | `{ product, options: [{ id, color, size, available, active }] }` |
| `GET /api/recommendations/home` | 카드 배열 (최대 8개, 프론트는 4개 사용) |
| `GET /api/products/{id}/recommendations` | 카드 배열 |

- `sort`: `newest`, `relevance`, `price-asc`, `price-desc`
- `color`, `size`는 하나씩만 받습니다.
- `image`는 사진이 없으면 빈 문자열입니다. `originalPrice`와 `modelUrl`은 값이 없으면 `null`이며, 목록·추천 카드와 상세의 `product`에 포함됩니다.
- `price`는 장바구니와 주문 금액에 사용하는 판매가입니다. 관리자 상품 등록·수정은 `originalPrice`와 `modelUrl`을 받습니다. 수정 요청에서 해당 필드를 생략하면 기존 값을 유지하고 `null`을 보내면 지웁니다.
- 관리자 GLB 업로드는 `POST /api/admin/models`의 multipart `file`에 보냅니다. 응답의 `url`을 상품의 `modelUrl`로 저장합니다.

## 환경변수

- `frontend/.env.example`을 `.env`로 복사해 쓴다. `.env`는 커밋하지 않는다.
- `/api` 요청은 기본으로 `http://127.0.0.1:8080`에 보낸다. 포트는 저장소 루트 `.env`의 `BACKEND_PORT`를 따른다.
- `BACKEND_URL`: 백엔드가 다른 곳에 있을 때만 `frontend/.env`에 적는다. 적으면 `BACKEND_PORT`보다 우선한다.
- `VITE_`로 시작하는 값은 브라우저에 그대로 공개되므로 비밀번호나 키를 넣지 않는다.

## 회원·마이페이지

- 가짜 서버의 예시 계정은 `src/mocks/account.ts`에 있다. 재설정 메일 대신 링크를 브라우저 콘솔에 찍는다.
- `DELETE /api/me`는 결제 확인 중인 건, 배송이 끝나지 않은 주문, 처리 중인 취소·교환·반품이 있으면 `409 ACCOUNT_WITHDRAWAL_BLOCKED`를 반환합니다.

## 재입고 알림

- `GET /api/me/restock-alerts` → `[{optionId, productId, name, color, size, available}]`
- `POST /api/me/restock-alerts` 본문 `{optionId}` → 204. 같은 옵션을 다시 보내도 204.
- `DELETE /api/me/restock-alerts/{optionId}` → 204
- 공개 상품의 품절 옵션을 신청할 수 있습니다. 이미 구매 가능한 옵션의 신청 요청도 204를 반환합니다.
- 판매 가능한 수량이 생기면 신청자에게 메일을 보내고 발송 성공 후 신청을 지웁니다. 상품 주소는 `{STORE_PUBLIC_URL}/products/{productId}`입니다.
