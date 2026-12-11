import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { DEMO, signInAs } from '../../mocks/account'
import { server } from '../../mocks/server'
import { renderAt } from '../../test/renderAt'

vi.mock('@google/model-viewer', () => ({}))

const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))

async function pickSoldOut() {
  await press('navy')
  await press('S 품절')
}

test('비회원이 재입고 알림을 누르면 로그인하라고 알린다', async () => {
  const router = renderAt('/products/p03')
  await pickSoldOut()
  await press('재입고 알림 받기')
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('link', { name: '로그인' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  expect(new URLSearchParams(router.state.location.search).get('redirect')).toBe('/products/p03')
})

test('회원은 알림을 신청하고 마이페이지에서 해제한다', async () => {
  signInAs(DEMO.email)
  const router = renderAt('/products/p03')
  await pickSoldOut()
  await press('재입고 알림 받기')
  expect(await screen.findByRole('button', { name: '재입고 알림 해제' })).toBeInTheDocument()
  await router.navigate('/mypage/restock')
  expect(await screen.findByText('navy / S')).toBeInTheDocument()
  await press('해제')
  expect(await screen.findByText('신청한 알림이 없어요')).toBeInTheDocument()
})

test('서버가 아직 지원하지 않으면 알려준다', async () => {
  signInAs(DEMO.email)
  server.use(http.post('/api/me/restock-alerts', () => new HttpResponse(null, { status: 404 })))
  renderAt('/products/p03')
  await pickSoldOut()
  await press('재입고 알림 받기')
  expect(await screen.findByRole('alert')).toHaveTextContent('아직 알림을 신청할 수 없어요')
})
