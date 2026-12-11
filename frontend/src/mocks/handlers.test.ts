import { api } from '../shared/api/client'
import type { ProductDetail, ProductSummary } from '../shared/api/types'

test('홈 추천은 마지막으로 본 상품의 카테고리를 먼저 보여준다', async () => {
  const detail = await api<ProductDetail>('/api/products/p17')
  const items = await api<ProductSummary[]>('/api/recommendations/home')
  expect(detail.product.categoryId).toBe('outer')
  expect(items).toHaveLength(8)
  const outer = await api<{ items: ProductSummary[] }>('/api/products?category=outer&pageSize=48')
  expect(outer.items.map((i) => i.id)).toContain(items[0]!.id)
})
