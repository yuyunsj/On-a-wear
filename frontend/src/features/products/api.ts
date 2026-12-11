import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '../../shared/api/client'
import type { Category, Page, ProductDetail, ProductSummary } from '../../shared/api/types'

export const useCategories = () =>
  useQuery({
    queryKey: ['categories'],
    queryFn: ({ signal }) => api<Category[]>('/api/categories', { signal }),
  })

export const useProducts = (search: URLSearchParams, enabled = true) =>
  useQuery({
    queryKey: ['products', search.toString()],
    queryFn: ({ signal }) => api<Page<ProductSummary>>(`/api/products?${search}`, { signal }),
    placeholderData: keepPreviousData,
    enabled,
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

export function useRecommendations({ productId, categoryId }: { productId?: string; categoryId?: string }) {
  const params = new URLSearchParams({ limit: '4' })
  if (productId) params.set('productId', productId)
  if (categoryId) params.set('categoryId', categoryId)
  return useQuery({
    queryKey: ['recommendations', params.toString()],
    queryFn: ({ signal }) => api<{ items: ProductSummary[] }>(`/api/recommendations?${params}`, { signal }),
  })
}
