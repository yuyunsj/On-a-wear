import { type CatalogQuery, type MockProduct, recommend, searchProducts } from './catalog'

const opt = (color: string, size: string, available: number) => ({ id: `${color}-${size}`, color, size, available, active: true })

const make = (partial: Partial<MockProduct> = {}): MockProduct => ({
  id: 'p', code: 'P', name: '상품', brand: '브랜드', price: 10000, modelUrl: null,
  categoryId: 'top', description: '', material: '', care: '', shippingInfo: '', measurementMethod: '', measurements: [],
  images: [], options: [opt('black', 'M', 5)],
  published: true, createdAt: '2026-01-01', updatedAt: '2026-01-01', version: 0, salesCount: 0, keywords: [], ...partial,
})

const base: CatalogQuery = { inStock: false, sort: 'newest', page: 1, pageSize: 24 }

test('색상과 사이즈는 같은 옵션이 만족해야 한다', () => {
  const p = make({ options: [opt('black', 'S', 1), opt('white', 'L', 1)] })
  expect(searchProducts([p], { ...base, color: 'black', size: 'L' }).items).toEqual([])
})

test('품절 제외는 조건에 맞는 옵션의 재고를 본다', () => {
  const p = make({ options: [opt('black', 'L', 0), opt('white', 'L', 3)] })
  expect(searchProducts([p], { ...base, color: 'black', inStock: true }).items).toEqual([])
})

test('관련도: 상품명 > 브랜드·카테고리 > 키워드', () => {
  const r = searchProducts(
    [make({ id: 'k', keywords: ['데님'] }), make({ id: 'b', brand: '데님사' }), make({ id: 'n', name: '데님 팬츠' })],
    { ...base, q: ' 데님 ', sort: 'relevance' },
  )
  expect(r.items.map((i) => i.id)).toEqual(['n', 'b', 'k'])
})

test('특수문자는 글자 그대로 찾는다', () => {
  const all = [make({ name: '셔츠 (오버핏)' }), make({ id: '2', name: '바지' })]
  expect(searchProducts(all, { ...base, q: '(' }).total).toBe(1)
})

test('가격 동점은 ID 오름차순, 비공개는 제외', () => {
  const r = searchProducts([make({ id: 'b' }), make({ id: 'a' }), make({ id: 'c', published: false })], { ...base, sort: 'price-asc' })
  expect(r.items.map((i) => i.id)).toEqual(['a', 'b'])
})

test('추천은 같은 카테고리 우선, 현재·품절 상품 제외, 인기순으로 채운다', () => {
  const all = [
    make({ id: 'me', categoryId: 'top' }),
    make({ id: 'same', categoryId: 'top', salesCount: 1 }),
    make({ id: 'hit', categoryId: 'bottom', salesCount: 99 }),
    make({ id: 'out', categoryId: 'top', options: [opt('black', 'M', 0)] }),
  ]
  expect(recommend(all, { productId: 'me', limit: 4 }).map((i) => i.id)).toEqual(['same', 'hit'])
})

test('빈 검색어는 상품 없이 입력 안내를 알린다', () => {
  expect(searchProducts([make()], { ...base, q: '  ' })).toMatchObject({ items: [], total: 0, searchPrompt: true })
})
