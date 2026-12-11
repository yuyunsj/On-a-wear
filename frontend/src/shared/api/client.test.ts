import { api } from './client'

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'XSRF-TOKEN=; max-age=0'
})

test('POST에는 CSRF 헤더와 JSON 본문을 보낸다', async () => {
  document.cookie = 'XSRF-TOKEN=abc'
  const f = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }))
  vi.stubGlobal('fetch', f)
  await api('/api/x', { method: 'POST', body: { a: 1 } })
  const [, init] = f.mock.calls[0]!
  expect(new Headers(init.headers).get('X-XSRF-TOKEN')).toBe('abc')
  expect(init.body).toBe('{"a":1}')
  expect(init.credentials).toBe('same-origin')
})

test('204는 undefined', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })))
  await expect(api('/api/x')).resolves.toBeUndefined()
})

test('HTML 502도 ApiError가 된다', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>', { status: 502 })))
  await expect(api('/api/x')).rejects.toMatchObject({ status: 502, code: 'UNKNOWN' })
})

test('연결 실패는 status 0', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fail')))
  await expect(api('/api/x')).rejects.toMatchObject({ status: 0, code: 'NETWORK' })
})
