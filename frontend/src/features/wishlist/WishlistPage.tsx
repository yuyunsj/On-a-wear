import { useQueries } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api, ApiError } from '../../shared/api/client'
import type { ProductDetail, ProductSummary } from '../../shared/api/types'
import { ProductCard } from '../../shared/ui/ProductCard'
import { toggleWish, useWishlist } from '../../shared/wishlist'
import { useMe } from '../auth/api'

const summary = ({ product, options }: ProductDetail): ProductSummary => ({
  id: product.id,
  name: product.name,
  price: product.price,
  originalPrice: product.originalPrice,
  image: product.images[0]?.url ?? '',
  soldOut: options.every((o) => o.available <= 0),
  modelUrl: product.modelUrl,
})

export function WishlistPage() {
  const userId = useMe().data?.id
  const ids = useWishlist(userId)
  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['product', id],
      queryFn: ({ signal }: { signal: AbortSignal }) => api<ProductDetail>(`/api/products/${encodeURIComponent(id)}`, { signal }),
    })),
  })

  return (
    <>
      <h1 className="mb-6 text-xl font-semibold">찜한 상품</h1>
      {ids.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-sm">찜한 상품이 없어요</p>
          <Link to="/" className="mt-4 inline-block rounded-full bg-neutral-900 px-6 py-2.5 text-sm text-white">상품 보기</Link>
        </div>
      ) : (
        <ul aria-label="찜한 상품" className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
          {ids.map((id, i) => {
            const { data, error, refetch } = results[i]!
            const gone = error instanceof ApiError && error.status >= 400 && error.status < 500
            return (
              <li key={id}>
                {data ? (
                  <ProductCard product={summary(data)} />
                ) : (
                  <div className="grid aspect-square place-content-center gap-3 rounded-md bg-neutral-100 p-4 text-center text-sm text-neutral-500">
                    {gone ? (
                      <>
                        <p>판매가 끝난 상품이에요</p>
                        <button type="button" className="underline" onClick={() => toggleWish(userId!, id)}>삭제</button>
                      </>
                    ) : error ? (
                      <button type="button" className="underline" onClick={() => refetch()}>다시 시도</button>
                    ) : (
                      <p>불러오는 중</p>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
