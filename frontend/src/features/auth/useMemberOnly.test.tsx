import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { useMemberOnly } from './useMemberOnly'

function Probe({ action }: { action: () => void }) {
  const { run, prompt } = useMemberOnly()
  return (
    <>
      <button onClick={() => run(action)}>run</button>
      {prompt}
    </>
  )
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => { resolve = r })
  return { promise, resolve }
}

afterEach(() => vi.unstubAllGlobals())

test('인증 조회 중 실행 요청을 큐에 넣고 회원 확인 후 실행한다', async () => {
  const pending = deferred<Response>()
  const action = vi.fn()
  vi.stubGlobal('fetch', vi.fn().mockReturnValue(pending.promise))
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <Probe action={action} />
      </QueryClientProvider>
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'run' }))
  expect(action).not.toHaveBeenCalled()
  await act(async () => pending.resolve(new Response('{"id":1}', { status: 200 })))
  await waitFor(() => expect(action).toHaveBeenCalledTimes(1))
})

test('인증되지 않은 실행 요청은 로그인 필요 dialog를 연다', async () => {
  const pending = deferred<Response>()
  const action = vi.fn()
  vi.stubGlobal('fetch', vi.fn().mockReturnValue(pending.promise))
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <Probe action={action} />
      </QueryClientProvider>
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'run' }))
  await act(async () => pending.resolve(new Response(null, { status: 401 })))
  expect(await screen.findByText('로그인이 필요해요')).toBeInTheDocument()
  expect(action).not.toHaveBeenCalled()
})
