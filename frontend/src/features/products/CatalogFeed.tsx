import { type Ref, useEffect, useRef } from 'react'
import { ProductCard } from '../../shared/ui/ProductCard'
import { Reveal } from '../../shared/ui/Reveal'
import { useProductFeed } from './api'

const button = 'mx-auto mt-10 block rounded-full border border-neutral-300 px-8 py-3 text-sm hover:border-neutral-900'

type Props = { category: string; title: string; ref: Ref<HTMLElement> }

export function CatalogFeed({ category, title, ref }: Props) {
  const { data, isPending, isError, hasNextPage, isFetching, fetchNextPage, refetch } = useProductFeed(category)
  const sentinel = useRef<HTMLDivElement>(null)
  const items = data?.pages.flatMap((page) => page.items) ?? []

  useEffect(() => {
    if (!sentinel.current || !hasNextPage || isFetching || isError || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => entries.some((entry) => entry.isIntersecting) && fetchNextPage(),
      { rootMargin: '400px' },
    )
    observer.observe(sentinel.current)
    return () => observer.disconnect()
  }, [hasNextPage, isFetching, isError, fetchNextPage])

  return (
    <section ref={ref} aria-labelledby="catalog-feed" className="mt-16 min-h-screen scroll-mt-40">
      <h2 id="catalog-feed" className="mb-4 text-lg font-semibold">{title}</h2>
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
        {items.map((product, i) => (
          <Reveal key={product.id} delay={(i % 4) * 100}>
            <ProductCard product={product} />
          </Reveal>
        ))}
      </div>
      <div ref={sentinel} />
      {isFetching && <p className="mt-10 text-center text-sm text-neutral-500">불러오는 중</p>}
      {!isFetching && isError && (
        <div className="mt-10 text-center">
          <p className="text-sm">상품을 불러오지 못했어요</p>
          <button type="button" className={button} onClick={() => (data ? fetchNextPage() : refetch())}>다시 시도</button>
        </div>
      )}
      {!isFetching && !isError && hasNextPage && (
        <button type="button" className={button} onClick={() => fetchNextPage()}>더 보기</button>
      )}
      {!isPending && !isError && !hasNextPage && (
        <p className="mt-10 text-center text-sm text-neutral-500">
          {items.length ? '모든 상품을 다 봤어요' : '등록된 상품이 없어요'}
        </p>
      )}
    </section>
  )
}
