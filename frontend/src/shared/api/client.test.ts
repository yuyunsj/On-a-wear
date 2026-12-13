import { api } from './client'

afterEach(() => {
  vi.unstubAllGlobals()
})

test('변경 요청은 토큰을 받아 와서 알려준 헤더로 보낸다', async () => {
  const f = vi
    .fn()
    .mockResolvedValueOnce(new Response('{"headerName":"X-CSRF-TOKEN","token":"abc"}'))
    .mockResolvedValueOnce(new Response('{}'))
  vi.stubGlobal('fetch', f)
  await api('/api/x', { method: 'POST', body: { a: 1 } })
  expect(f.mock.calls[0]![0]).toBe('/api/auth/csrf')
  const [path, init] = f.mock.calls[1]!
  expect(path).toBe('/api/x')
  expect(new Headers(init.headers).get('X-CSRF-TOKEN')).toBe('abc')
  expect(init.body).toBe('{"a":1}')
  expect(init.credentials).toBe('same-origin')
})

test('조회 요청은 토큰을 받지 않는다', async () => {
  const f = vi.fn().mockResolvedValue(new Response('{}'))
  vi.stubGlobal('fetch', f)
  await api('/api/x')
  expect(f).toHaveBeenCalledTimes(1)
})

test('204는 undefined', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })))
  await expect(api('/api/x')).resolves.toBeUndefined()
})

 test('HTML 502도 ApiError가 된다', async () => {
   vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>', { status: 502 })))
   await expect(api('/api/x')).rejects.toMatchObject({ status: 502, code: 'UNKNOWN', message: '서버 오류가 발생했습니다' })
 })
 
test('200 non-JSON 응답은 INVALID_RESPONSE가 된다', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>', { status: 200 })))
  await expect(api('/api/x')).rejects.toMatchObject({ status: 200, code: 'INVALID_RESPONSE' })
})

test('연결 실패는 status 0', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fail')))
  await expect(api('/api/x')).rejects.toMatchObject({ status: 0, code: 'NETWORK' })
})
