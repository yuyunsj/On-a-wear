import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '../../shared/api/client'
import type { OrderDetail, OrderSummary, Profile } from '../../shared/api/types'

export const PAGE_SIZE = 10

export const useOrders = (page: number) =>
  useQuery({
    queryKey: ['my', 'orders', page],
    queryFn: ({ signal }) =>
      api<{ items: OrderSummary[]; total: number }>(`/api/me/orders?page=${page}&pageSize=${PAGE_SIZE}`, { signal }),
  })

export const useOrder = (id: string) =>
  useQuery({
    queryKey: ['my', 'order', id],
    queryFn: ({ signal }) => api<OrderDetail>(`/api/me/orders/${encodeURIComponent(id)}`, { signal }),
  })

export function useUpdateProfile() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { name: string; phone: string }) => api<Profile>('/api/me', { method: 'PATCH', body }),
    onSuccess: (profile) => client.setQueryData(['me'], profile),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) client.setQueryData(['me'], null)
    },
  })
}

export const useLogout = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api<void>('/api/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      client.setQueryData(['me'], null)
      client.removeQueries({ queryKey: ['my'] })
      client.removeQueries({ queryKey: ['cart'] })
    },
  })
}

export function useDeactivate() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { password: string }) => api<void>('/api/me', { method: 'DELETE', body }),
    onSuccess: () => {
      client.setQueryData(['me'], null)
      client.removeQueries({ queryKey: ['my'] })
      client.removeQueries({ queryKey: ['cart'] })
    },
    onError: () => client.invalidateQueries({ queryKey: ['me'] }),
  })
}
