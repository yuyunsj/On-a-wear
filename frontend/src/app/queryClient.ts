import { QueryCache, QueryClient } from '@tanstack/react-query'
import { ApiError } from '../shared/api/client'

const rejected = (error: unknown) => error instanceof ApiError && error.status >= 400 && error.status < 500

export function createQueryClient(retry = true) {
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (error instanceof ApiError && error.status === 401 && query.queryKey[0] === 'my') {
          client.setQueryData(['me'], null)
        }
      },
    }),
    defaultOptions: { queries: { retry: retry && ((count, error) => !rejected(error) && count < 2) } },
  })
  return client
}
