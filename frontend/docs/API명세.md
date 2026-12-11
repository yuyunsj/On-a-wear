# On-a-wear API 명세

> 초안입니다. 백엔드 담당 검토가 필요합니다. 바꿀 때는 이 문서, 프론트 타입, 가짜 서버를 함께 고칩니다.

## 공통 규칙

| 항목 | 규칙 |
| --- | --- |
| 형식 | 요청·응답 모두 JSON, 경로는 `/api`로 시작 |
| 인증 | 서버 세션 쿠키 |
| CSRF | `GET /api/csrf`가 `XSRF-TOKEN` 쿠키를 내려주고, 상태를 바꾸는 요청은 `X-XSRF-TOKEN` 헤더에 같은 값을 보냄 |
| 가격 | 원 단위 정수 |
| 페이지 | `page`는 1부터, 한 페이지 12개 |
| 내용 없음 | 204 |
| 오류 | 4xx·5xx와 아래 본문 |

```json
{ "code": "PRODUCT_NOT_FOUND", "message": "상품을 찾을 수 없습니다", "fields": { "email": "이미 사용 중인 이메일입니다" } }
```

`fields`는 입력 오류일 때만 보냅니다.

## 둘러보기

### GET /api/categories

```json
[{ "id": "top", "name": "상의" }, { "id": "bottom", "name": "하의" }]
```

### GET /api/products

| 파라미터 | 설명 |
| --- | --- |
| `q` | 검색어. 앞뒤 공백 제거 후 상품명·브랜드·카테고리·상품 키워드 부분 일치 |
| `category` | 카테고리 id |
| `minPrice`, `maxPrice` | 가격 범위(원) |
| `color`, `size` | 여러 번 보낼 수 있음. 색상과 사이즈는 **같은 옵션 하나**가 함께 만족해야 함 |
| `inStock` | `true`면 위 조건을 만족하는 옵션에 판매 가능 재고가 있어야 함 |
| `sort` | `latest`(기본), `priceAsc`, `priceDesc`, `relevance`(검색 기본). 동점은 id 오름차순 |
| `page` | 1부터 |

공개 상품만 반환합니다. 관련도는 상품명 일치 > 브랜드·카테고리 일치 > 상품 키워드 일치 순입니다.

```json
{
  "items": [
    { "id": "p01", "name": "베이직 티셔츠", "brand": "모노", "price": 19000, "thumbnailUrl": "/images/p01.jpg", "modelUrl": "/models/p01.glb", "soldOut": false }
  ],
  "page": 1,
  "size": 12,
  "totalElements": 28,
  "totalPages": 3
}
```

`thumbnailUrl`은 이미지가 없으면 `null`입니다. `modelUrl`은 3D 모델 파일(GLB) 주소이며, 없으면 `null`입니다. 관리자 상품 등록과 파일 저장에도 이 항목이 필요합니다.

### GET /api/products/filters

```json
{ "colors": ["black", "white"], "sizes": ["S", "M", "L"] }
```

### GET /api/products/{id}

비공개이거나 없는 상품은 404 `PRODUCT_NOT_FOUND`.

```json
{
  "id": "p01", "name": "베이직 티셔츠", "brand": "모노", "price": 19000,
  "thumbnailUrl": "/images/p01.jpg", "modelUrl": "/models/p01.glb", "soldOut": false, "categoryId": "top",
  "description": "설명", "material": "면 100%", "care": "찬물 세탁",
  "shippingInfo": "배송 안내", "exchangeInfo": "교환 안내",
  "images": ["/images/p01.jpg"],
  "options": [{ "id": "p01-black-M", "color": "black", "size": "M", "availableQty": 5 }],
  "sizeChart": { "measureGuide": "측정 방법", "rows": [{ "size": "M", "values": { "총장": 68, "가슴단면": 52 } }] },
  "wearingShots": [{ "imageUrl": "/images/p01-fit.jpg", "size": "M" }]
}
```

### GET /api/recommendations?productId=&categoryId=&limit=4

- `categoryId`(홈: 마지막으로 본 상품의 카테고리) 또는 `productId`(상품 상세)의 같은 카테고리를 우선하고, 부족하면 전체 인기 상품으로 채웁니다.
- 공개 상태이고 재고가 있는 상품만 반환합니다. `productId`는 제외합니다.
- 인기순, 동점은 최근 등록순과 id 오름차순입니다.

```json
{ "items": [] }
```

## 이후 단계 (경로 초안, 본문은 해당 단계에서 작성)

| 메서드 | 경로 | 용도 |
| --- | --- | --- |
| POST | `/api/auth/signup` | 회원가입 |
| POST | `/api/auth/login`, `/api/auth/logout` | 로그인·로그아웃 |
| GET | `/api/auth/me` | 로그인 상태 |
| POST | `/api/auth/password/forgot`, `/api/auth/password/reset` | 비밀번호 재설정 |
| GET, POST | `/api/cart/items` | 장바구니 조회·담기 |
| PATCH, DELETE | `/api/cart/items/{id}` | 수량 변경·삭제 |
| POST | `/api/cart/merge` | 로그인 후 장바구니 병합 |
| POST | `/api/checkouts` | 주문서 생성 |
| GET | `/api/checkouts/{id}` | 주문서 조회 |
| POST | `/api/checkouts/{id}/payments` | 결제 시도 생성 |
| GET | `/api/checkouts/{id}/payment` | 결제 상태 조회 |
| POST | `/api/payments/confirm` | 결제 승인 확인 |
| GET | `/api/orders`, `/api/orders/{id}` | 주문 내역·상세 |
| GET, PATCH | `/api/me` | 회원정보 |
| POST | `/api/me/withdraw` | 탈퇴 |
| POST | `/api/admin/auth/login`, `/api/admin/auth/mfa`, `/api/admin/auth/logout` | 관리자 인증 |
| GET, POST | `/api/admin/products` | 상품 목록·등록 |
| GET, PUT | `/api/admin/products/{id}` | 상품 상세·수정 |
| PATCH | `/api/admin/products/{id}/visibility` | 공개 전환 |
| POST | `/api/admin/images` | 이미지 업로드 |
| GET | `/api/admin/inventory` | 옵션 재고 |
| GET, POST | `/api/admin/inventory/{optionId}/adjustments` | 재고 이력·조정 |
| GET | `/api/admin/orders`, `/api/admin/orders/{id}` | 주문 목록·상세 |
| POST | `/api/admin/orders/{id}/prepare`, `/ship`, `/deliver` | 상품 준비·출고·배송 완료 |
