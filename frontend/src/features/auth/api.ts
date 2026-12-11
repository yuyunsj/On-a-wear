import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '../../shared/api/client'
import type { Profile } from '../../shared/api/types'

async function fetchMe({ signal }: { signal: AbortSignal }) {
  try {
    return await api<Profile>('/api/me', { signal })
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return null
    throw error
  }
}

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: fetchMe, retry: false, staleTime: 60_000 })

export function useLogin() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { email: string; password: string; redirect: string }) =>
      api<{ profile: Profile; redirect: string; cartReviewRequired: boolean }>('/api/auth/login', { method: 'POST', body }),
    onSuccess: ({ profile }) => {
      client.removeQueries({ queryKey: ['my'] })
      client.resetQueries({ queryKey: ['cart'] })
      client.setQueryData(['me'], profile)
    },
  })
}

export const useSignup = () =>
  useMutation({
    mutationFn: (body: { name: string; email: string; password: string; passwordConfirmation: string; termsAccepted: boolean }) =>
      api<Profile>('/api/auth/signup', { method: 'POST', body }),
  })

export const useRequestReset = () =>
  useMutation({
    mutationFn: (body: { email: string }) => api<unknown>('/api/auth/password-reset-requests', { method: 'POST', body }),
  })

export const useResetPassword = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { token: string; password: string; passwordConfirmation: string }) =>
      api<void>('/api/auth/password-resets', { method: 'POST', body }),
    onSuccess: () => client.setQueryData(['me'], null),
  })
}
