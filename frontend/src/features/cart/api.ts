import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../shared/api/client'
import type { CartView } from '../../shared/api/types'

export const useCart = (enabled = true) =>
  useQuery({ queryKey: ['cart'], queryFn: ({ signal }) => api<CartView>('/api/cart', { signal }), enabled })

function useCartMutation<T>(request: (input: T) => Promise<CartView>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: request,
    onSuccess: (cart) => client.setQueryData(['cart'], cart),
    onError: () => client.invalidateQueries({ queryKey: ['cart'] }),
  })
}

const item = (optionId: string) => `/api/cart/items/${encodeURIComponent(optionId)}`

export const useAddToCart = () =>
  useCartMutation((body: { optionId: string; quantity: number }) => api<CartView>('/api/cart/items', { method: 'POST', body }))

export const useUpdateItem = () =>
  useCartMutation(({ optionId, ...body }: { optionId: string; quantity?: number; selected?: boolean }) =>
    api<CartView>(item(optionId), { method: 'PATCH', body }),
  )

export const useRemoveItem = () => useCartMutation((optionId: string) => api<CartView>(item(optionId), { method: 'DELETE' }))

export const useSelectAll = () =>
  useCartMutation((selected: boolean) => api<CartView>('/api/cart/selection', { method: 'PATCH', body: { selected } }))
