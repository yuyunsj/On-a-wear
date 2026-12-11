import { type FormEvent, useRef } from 'react'
import { useSearchParams } from 'react-router'
import { ProductCard } from '../../shared/ui/ProductCard'
import { Retry } from '../../shared/ui/Retry'
import { useCategories, useProductFilters, useProducts } from '../products/api'
import { Filters } from './Filters'

const pill = 'rounded-full border border-neutral-300 px-5 py-2 text-sm hover:border-neutral-900 disabled:opacity-30'
const FILTERS = ['category', 'minPrice', 'maxPrice', 'color', 'size', 'inStock']

function SearchBox({ term, onSearch }: { term: string; onSearch: (q: string) => void }) {
  const input = useRef<HTMLInputElement>(null)

  function submit(event: FormEvent) {
    event.preventDefault()
    onSearch(input.current!.value.trim())
  }

  function clear() {
    input.current!.value = ''
    input.current!.focus()
  }

  return (
    <form role="search" onSubmit={submit} className="mb-6 flex gap-2">
      <input ref={input} type="search" aria-label="상품 검색" placeholder="상품 검색" defaultValue={term} autoFocus={!term} className="min-w-0 flex-1 rounded-full bg-neutral-100 px-5 py-3 text-sm [&::-webkit-search-cancel-button]:hidden" />
      <button type="button" aria-label="검색어 지우기" className={pill} onClick={clear}>지우기</button>
      <button type="submit" className="rounded-full bg-neutral-900 px-5 py-2 text-sm text-white">검색</button>
    </form>
  )
}

export function CatalogPage({ searching = false }: { searching?: boolean }) {
  const [params, setParams] = useSearchParams()
  const term = params.get('q')?.trim() ?? ''
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1)
  const prompt = searching && !term

  const query = new URLSearchParams({ pageSize: '12', page: String(page) })
  for (const name of [...FILTERS, 'sort']) if (params.get(name)) query.set(name, params.get(name)!)
  if (searching) query.set('q', term)

  const { data: categories = [] } = useCategories()
  const filters = useProductFilters()
  const products = useProducts(query, !prompt)

  function change(changes: Record<string, string>) {
    const next = new URLSearchParams(params)
    next.delete('page')
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value)
      else next.delete(name)
    }
    setParams(next)
  }

  function turn(to: number) {
    const next = new URLSearchParams(params)
    if (to > 1) next.set('page', String(to))
    else next.delete('page')
    setParams(next)
    window.scrollTo({ top: 0 })
  }

  function reset() {
    change(Object.fromEntries(FILTERS.map((name) => [name, ''])))
  }

  const title = searching
    ? term ? `‘${term}’ 검색 결과` : '검색'
    : categories.find((c) => c.id === params.get('category'))?.name ?? '전체 상품'
  const data = products.data
  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1

  return (
    <>
      {searching && <SearchBox key={term} term={term} onSearch={(q) => change({ q })} />}
      <h1 className="mb-4 text-xl font-semibold">{title}</h1>
      {prompt ? (
        <p className="py-16 text-center text-sm text-neutral-500">검색어를 입력해 주세요</p>
      ) : (
        <>
          <Filters
            params={params}
            categories={categories}
            options={filters.isError ? undefined : filters.data}
            searching={searching}
            onChange={change}
          />
          {products.isPending ? (
            <p className="py-24 text-center text-sm text-neutral-500">불러오는 중</p>
          ) : products.isError || !data ? (
            <Retry onRetry={products.refetch} />
          ) : (
            <div aria-busy={products.isPlaceholderData} className={products.isPlaceholderData ? 'opacity-50' : ''}>
              <p className="mb-4 text-sm text-neutral-500">상품 {data.total}개</p>
              {data.total === 0 ? (
                <div className="py-16 text-center">
                  <p className="text-sm">조건에 맞는 상품이 없어요</p>
                  {searching && <p className="mt-1 text-sm text-neutral-500">다른 검색어로 찾아보세요</p>}
                  {FILTERS.some((name) => params.get(name)) && (
                    <button type="button" className={`${pill} mt-4`} onClick={reset}>필터 초기화</button>
                  )}
                </div>
              ) : data.items.length === 0 ? (
                <div className="py-16 text-center">
                  <button type="button" className={pill} onClick={() => turn(1)}>첫 페이지로</button>
                </div>
              ) : (
                <>
                  <ul aria-label="상품 목록" className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
                    {data.items.map((product) => (
                      <li key={product.id}>
                        <ProductCard product={product} />
                      </li>
                    ))}
                  </ul>
                  <nav aria-label="페이지" className="mt-10 flex items-center justify-center gap-4">
                    <button type="button" className={pill} disabled={page <= 1} onClick={() => turn(page - 1)}>이전</button>
                    <span className="text-sm">{page} / {pages}</span>
                    <button type="button" className={pill} disabled={page >= pages} onClick={() => turn(page + 1)}>다음</button>
                  </nav>
                </>
              )}
            </div>
          )}
        </>
      )}
    </>
  )
}
