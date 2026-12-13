export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

type Init = { method?: string; body?: unknown; signal?: AbortSignal }

export async function api<T>(path: string, { method = 'GET', body, signal }: Init = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (method !== 'GET') {
    const csrf = await api<{ headerName: string; token: string }>('/api/auth/csrf', { signal })
    headers[csrf.headerName] = csrf.token
  }

  let response: Response
  try {
    response = await fetch(path, {
      method,
      headers,
      signal,
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, 'NETWORK', '서버에 연결할 수 없습니다')
  }

  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => undefined)
  if (!response.ok) {
    const message = data?.message ?? (response.status >= 500 ? '서버 오류가 발생했습니다' : '요청을 처리하지 못했습니다')
    throw new ApiError(response.status, data?.code ?? 'UNKNOWN', message, data?.details)
  }
  if (data === undefined) {
    throw new ApiError(response.status, 'INVALID_RESPONSE', '응답을 처리하지 못했습니다')
  }
  return data as T
}
