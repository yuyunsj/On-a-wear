import { http, HttpResponse } from 'msw/http'
import { type CatalogQuery, recommend, searchProducts, toDetail } from './catalog'
import { categories, products } from './data/products'

const price = (value: string | null) => (value === null || value === '' ? undefined : Number(value))

function readQuery(url: string): CatalogQuery {
  const p = new URL(url).searchParams
  return {
    q: p.get('q') ?? undefined,
    category: p.get('category') ?? undefined,
    minPrice: price(p.get('minPrice')),
    maxPrice: price(p.get('maxPrice')),
    color: p.getAll('color'),
    size: p.getAll('size'),
    inStock: p.get('inStock') === 'true',
    sort: (p.get('sort') as CatalogQuery['sort'] | null) ?? 'latest',
    page: Math.max(1, Number(p.get('page')) || 1),
  }
}

const unique = (values: string[]) => [...new Set(values)]

export const handlers = [
  http.get('/api/categories', () => HttpResponse.json(categories)),
  http.get('/api/products', ({ request }) => HttpResponse.json(searchProducts(products, readQuery(request.url)))),
  http.get('/api/products/filters', () => {
    const options = products.filter((p) => p.visible).flatMap((p) => p.options)
    return HttpResponse.json({
      colors: unique(options.map((o) => o.color)),
      sizes: unique(options.map((o) => o.size)),
    })
  }),
  http.get('/api/products/:id', ({ params }) => {
    const product = products.find((p) => p.id === params.id && p.visible)
    return product
      ? HttpResponse.json(toDetail(product))
      : HttpResponse.json({ code: 'PRODUCT_NOT_FOUND', message: '상품을 찾을 수 없습니다' }, { status: 404 })
  }),
  http.get('/api/recommendations', ({ request }) => {
    const p = new URL(request.url).searchParams
    return HttpResponse.json({
      items: recommend(products, {
        productId: p.get('productId') ?? undefined,
        categoryId: p.get('categoryId') ?? undefined,
        limit: Number(p.get('limit')) || 4,
      }),
    })
  }),
]
