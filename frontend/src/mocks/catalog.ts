import type { Product, ProductDetail, ProductOption, ProductPage, ProductSummary } from '../shared/api/types'
import { categories } from './data/products'

export type MockProduct = Product & { options: ProductOption[]; salesCount: number }

export type CatalogQuery = {
  q?: string
  category?: string
  minPrice?: number
  maxPrice?: number
  color?: string
  size?: string
  inStock: boolean
  sort?: 'newest' | 'price-asc' | 'price-desc' | 'relevance'
  page: number
  pageSize: number
}

const isSoldOut = (p: MockProduct) => p.options.every((o) => !o.active || o.available <= 0)

export const toSummary = (p: MockProduct): ProductSummary => ({
  id: p.id,
  name: p.name,
  price: p.price,
  originalPrice: p.originalPrice,
  image: p.images[0]?.url ?? '',
  soldOut: isSoldOut(p),
  modelUrl: p.modelUrl,
})

export function toDetail({ options, salesCount, ...product }: MockProduct): ProductDetail {
  return { product, options: options.filter((o) => o.active) }
}

function relevance(p: MockProduct, q: string) {
  const has = (text: string) => text.toLowerCase().includes(q)
  if (has(p.name)) return 3
  if (has(p.brand) || has(categories.find((c) => c.id === p.categoryId)?.name ?? '')) return 2
  return p.keywords.some(has) ? 1 : 0
}

function matchesOptions(p: MockProduct, { color, size, inStock }: CatalogQuery) {
  if (!color && !size && !inStock) return true
  return p.options.some(
    (o) => o.active && (!color || o.color === color) && (!size || o.size === size) && (!inStock || o.available > 0),
  )
}

const byId = (a: MockProduct, b: MockProduct) => a.id.localeCompare(b.id)

export function searchProducts(all: MockProduct[], query: CatalogQuery): ProductPage {
  const { page, pageSize } = query
  const q = query.q?.trim().toLowerCase() ?? ''
  if (query.q !== undefined && !q) return { items: [], page, size: pageSize, total: 0, searchPrompt: true }

  const found = all.filter(
    (p) =>
      p.published &&
      (!q || relevance(p, q) > 0) &&
      (!query.category || p.categoryId === query.category) &&
      (query.minPrice === undefined || p.price >= query.minPrice) &&
      (query.maxPrice === undefined || p.price <= query.maxPrice) &&
      matchesOptions(p, query),
  )

  const compare: Record<NonNullable<CatalogQuery['sort']>, (a: MockProduct, b: MockProduct) => number> = {
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
    'price-asc': (a, b) => a.price - b.price,
    'price-desc': (a, b) => b.price - a.price,
    relevance: (a, b) => (q ? relevance(b, q) - relevance(a, q) : 0),
  }
  const sort = query.sort ?? (q ? 'relevance' : 'newest')
  found.sort((a, b) => compare[sort](a, b) || byId(a, b))

  return {
    items: found.slice((page - 1) * pageSize, page * pageSize).map(toSummary),
    page,
    size: pageSize,
    total: found.length,
    searchPrompt: false,
  }
}

export function recommend(
  all: MockProduct[],
  { productId, categoryId, limit }: { productId?: string; categoryId?: string; limit: number },
): ProductSummary[] {
  const preferred = categoryId ?? all.find((p) => p.id === productId)?.categoryId
  return all
    .filter((p) => p.published && !isSoldOut(p) && p.id !== productId)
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
