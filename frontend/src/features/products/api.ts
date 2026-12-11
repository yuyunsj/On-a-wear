import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { api } from '../../shared/api/client'
import type { Category, ProductDetail, ProductPage, ProductSummary } from '../../shared/api/types'

export const useCategories = () =>
  useQuery({
    queryKey: ['categories'],
    queryFn: ({ signal }) => api<Category[]>('/api/categories', { signal }),
  })

export const useProducts = (search: URLSearchParams, enabled = true) =>
  useQuery({
    queryKey: ['products', search.toString()],
    queryFn: ({ signal }) => api<ProductPage>(`/api/products?${search}`, { signal }),
    placeholderData: keepPreviousData,
    enabled,
  })

export const useProductFeed = (category: string) =>
  useInfiniteQuery({
    queryKey: ['product-feed', category],
    queryFn: ({ pageParam, signal }) =>
      api<ProductPage>(
        `/api/products?${new URLSearchParams({ sort: 'newest', pageSize: '12', page: String(pageParam), ...(category && { category }) })}`,
        { signal },
      ),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.size < last.total ? last.page + 1 : undefined),
  })

export const useProductFilters = () =>
  useQuery({
    queryKey: ['product-filters'],
    queryFn: ({ signal }) => api<{ colors: string[]; sizes: string[] }>('/api/products/filters', { signal }),
  })

export const useProduct = (id: string) =>
  useQuery({
    queryKey: ['product', id],
    queryFn: ({ signal }) => api<ProductDetail>(`/api/products/${encodeURIComponent(id)}`, { signal }),
  })

export function useRecommendations(productId?: string) {
  const path = productId ? `/api/products/${encodeURIComponent(productId)}/recommendations` : '/api/recommendations/home'
  return useQuery({
    queryKey: ['recommendations', path],
    queryFn: ({ signal }) => api<ProductSummary[]>(path, { signal }),
    select: (items) => items.slice(0, 4),
  })
}
