import type { Page, ProductDetail, ProductSummary } from '../shared/api/types'
import { categories } from './data/products'

export type MockProduct = ProductDetail & {
  visible: boolean
  createdAt: string
  salesCount: number
  keywords: string[]
}

export type CatalogQuery = {
  q?: string
  category?: string
  minPrice?: number
  maxPrice?: number
  color: string[]
  size: string[]
  inStock: boolean
  sort: 'latest' | 'priceAsc' | 'priceDesc' | 'relevance'
  page: number
}

const PAGE_SIZE = 12

const isSoldOut = (p: MockProduct) => p.options.every((o) => o.availableQty <= 0)

export const toSummary = (p: MockProduct): ProductSummary => ({
  id: p.id,
  name: p.name,
  brand: p.brand,
  price: p.price,
  thumbnailUrl: p.thumbnailUrl,
  modelUrl: p.modelUrl,
  soldOut: isSoldOut(p),
})

export function toDetail(p: MockProduct): ProductDetail {
  const { visible, createdAt, salesCount, keywords, ...detail } = p
  return { ...detail, soldOut: isSoldOut(p) }
}

function relevance(p: MockProduct, q: string) {
  const has = (text: string) => text.toLowerCase().includes(q)
  if (has(p.name)) return 3
  if (has(p.brand) || has(categories.find((c) => c.id === p.categoryId)?.name ?? '')) return 2
  return p.keywords.some(has) ? 1 : 0
}

function matchesOptions(p: MockProduct, { color, size, inStock }: CatalogQuery) {
  if (!color.length && !size.length && !inStock) return true
  return p.options.some(
    (o) =>
      (!color.length || color.includes(o.color)) &&
      (!size.length || size.includes(o.size)) &&
      (!inStock || o.availableQty > 0),
  )
}

const byId = (a: MockProduct, b: MockProduct) => a.id.localeCompare(b.id)

export function searchProducts(all: MockProduct[], query: CatalogQuery): Page<ProductSummary> {
  const q = query.q?.trim().toLowerCase() ?? ''
  const found = all.filter(
    (p) =>
      p.visible &&
      (!q || relevance(p, q) > 0) &&
      (!query.category || p.categoryId === query.category) &&
      (query.minPrice === undefined || p.price >= query.minPrice) &&
      (query.maxPrice === undefined || p.price <= query.maxPrice) &&
      matchesOptions(p, query),
  )

  const compare: Record<CatalogQuery['sort'], (a: MockProduct, b: MockProduct) => number> = {
    latest: (a, b) => b.createdAt.localeCompare(a.createdAt),
    priceAsc: (a, b) => a.price - b.price,
    priceDesc: (a, b) => b.price - a.price,
    relevance: (a, b) => (q ? relevance(b, q) - relevance(a, q) : b.createdAt.localeCompare(a.createdAt)),
  }
  found.sort((a, b) => compare[query.sort](a, b) || byId(a, b))

  return {
    items: found.slice((query.page - 1) * PAGE_SIZE, query.page * PAGE_SIZE).map(toSummary),
    page: query.page,
    size: PAGE_SIZE,
    totalElements: found.length,
    totalPages: Math.ceil(found.length / PAGE_SIZE),
  }
}

export function recommend(
  all: MockProduct[],
  { productId, categoryId, limit }: { productId?: string; categoryId?: string; limit: number },
): ProductSummary[] {
  const preferred = categoryId ?? all.find((p) => p.id === productId)?.categoryId
  return all
    .filter((p) => p.visible && !isSoldOut(p) && p.id !== productId)
    .sort(
      (a, b) =>
        Number(b.categoryId === preferred) - Number(a.categoryId === preferred) ||
        b.salesCount - a.salesCount ||
        b.createdAt.localeCompare(a.createdAt) ||
        byId(a, b),
    )
    .slice(0, limit)
    .map(toSummary)
}
