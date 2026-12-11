import { http, HttpResponse } from 'msw/http'
import { accountHandlers } from './account'
import { checkoutHandlers } from './checkout'
import { shopHandlers } from './shop'
import { type CatalogQuery, recommend, searchProducts, toDetail } from './catalog'
import { categories, products } from './data/products'

const price = (value: string | null) => (value === null || value === '' ? undefined : Number(value))

const RECENT = 'mockRecentCategory'

function readQuery(url: string): CatalogQuery {
  const p = new URL(url).searchParams
  return {
    q: p.get('q') ?? undefined,
    category: p.get('category') ?? undefined,
    minPrice: price(p.get('minPrice')),
    maxPrice: price(p.get('maxPrice')),
    color: p.get('color') ?? undefined,
    size: p.get('size') ?? undefined,
    inStock: p.get('inStock') === 'true',
    sort: (p.get('sort') as CatalogQuery['sort']) ?? undefined,
    page: Math.max(1, Number(p.get('page')) || 1),
    pageSize: Number(p.get('pageSize')) || 24,
  }
}

const unique = (values: string[]) => [...new Set(values)]

const notFound = () => HttpResponse.json({ code: 'PRODUCT_NOT_FOUND', message: '상품을 찾을 수 없습니다' }, { status: 404 })

const visible = (id: unknown) => products.find((p) => p.id === id && p.published)

export const handlers = [
  ...accountHandlers,
  ...shopHandlers,
  ...checkoutHandlers,
  http.get('/api/auth/csrf', () => HttpResponse.json({ headerName: 'X-CSRF-TOKEN', token: 'mock-token' })),
  http.get('/api/categories', () => HttpResponse.json([...categories].sort((a, b) => a.name.localeCompare(b.name, 'ko')))),
  http.get('/api/products', ({ request }) => HttpResponse.json(searchProducts(products, readQuery(request.url)))),
  http.get('/api/products/filters', () => {
    const options = products.filter((p) => p.published).flatMap((p) => p.options)
    return HttpResponse.json({
      colors: unique(options.map((o) => o.color)),
      sizes: unique(options.map((o) => o.size)),
    })
  }),
  http.get('/api/products/:id/recommendations', ({ params }) =>
    visible(params.id)
      ? HttpResponse.json(recommend(products, { productId: String(params.id), limit: 8 }))
      : notFound(),
  ),
  http.get('/api/products/:id', ({ params }) => {
    const product = visible(params.id)
    if (!product) return notFound()
    sessionStorage.setItem(RECENT, product.categoryId)
    return HttpResponse.json(toDetail(product))
  }),
  http.get('/api/recommendations/home', () =>
    HttpResponse.json(recommend(products, { categoryId: sessionStorage.getItem(RECENT) ?? undefined, limit: 8 })),
  ),
]
