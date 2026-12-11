import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '../../shared/api/client'
import type { Checkout, Destination, PaymentView } from '../../shared/api/types'

const base = (id: string) => `/api/checkouts/${encodeURIComponent(id)}`

export type ShippingInput = { buyerName: string; buyerEmail: string; buyerPhone: string; destination: Destination }

export function useCreateCheckout() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api<Checkout>('/api/checkouts', { method: 'POST' }),
    onSuccess: (checkout) => client.setQueryData(['my', 'checkout', checkout.id], checkout),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) client.setQueryData(['me'], null)
      client.invalidateQueries({ queryKey: ['cart'] })
    },
  })
}

export const useCheckout = (id: string) =>
  useQuery({
    queryKey: ['my', 'checkout', id],
    queryFn: ({ signal }) => api<Checkout>(base(id), { signal }),
  })

export const usePaymentStatus = (id: string) =>
  useQuery({
    queryKey: ['my', 'payment', id],
    queryFn: ({ signal }) => api<PaymentView>(`${base(id)}/payment-status`, { signal }),
    staleTime: 0,
    refetchInterval: (query) => (query.state.data?.status === 'PENDING' ? 2000 : false),
  })

export const saveShipping = (id: string, body: ShippingInput) => api<Checkout>(base(id), { method: 'PATCH', body })

export const startPayment = (id: string, quoteVersion: number) =>
  api<PaymentView>(`${base(id)}/payment-attempts`, { method: 'POST', body: { quoteVersion } })

export function useDemoOutcome(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ attemptId, outcome }: { attemptId: string; outcome: string }) =>
      api<PaymentView>(`/api/demo/checkouts/${encodeURIComponent(id)}/payment-attempts/${encodeURIComponent(attemptId)}/outcome`, {
        method: 'POST',
        body: { outcome },
      }),
    onSuccess: (payment) => client.setQueryData(['my', 'payment', id], payment),
  })
}
