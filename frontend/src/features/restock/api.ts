import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '../../shared/api/client'
import type { RestockAlert } from '../../shared/api/types'

export const useRestockAlerts = (enabled = true) =>
  useQuery({
    queryKey: ['my', 'restock'],
    queryFn: ({ signal }) => api<RestockAlert[]>('/api/me/restock-alerts', { signal }),
    enabled,
  })

export function useToggleRestock() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ optionId, on }: { optionId: string; on: boolean }) =>
      on
        ? api<void>('/api/me/restock-alerts', { method: 'POST', body: { optionId } })
        : api<void>(`/api/me/restock-alerts/${encodeURIComponent(optionId)}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['my', 'restock'] }),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) client.setQueryData(['me'], null)
    },
  })
}

export const unsupported = (error: unknown) => error instanceof ApiError && (error.status === 404 || error.status === 405)
