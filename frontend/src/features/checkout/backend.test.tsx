import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { DEMO, signInAs, signOutMock } from '../../mocks/account'
import { server } from '../../mocks/server'
import { renderAt } from '../../test/renderAt'

vi.mock('@google/model-viewer', () => ({}))

const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))
const fill = async (label: string, value: string) => userEvent.type(await screen.findByLabelText(label), value)

beforeEach(() => {
  signInAs(DEMO.email)
  localStorage.setItem('mockCart', JSON.stringify({ u1: [{ optionId: 'p01-navy-M', quantity: 1, selected: true, addedPrice: 19000 }] }))
})

async function submitOrder() {
  const router = renderAt('/cart')
  await press('주문하기')
  await fill('주문자 연락처', '010-1111-2222')
  await fill('받는 사람 연락처', '010-3333-4444')
  await fill('우편번호', '04524')
  await fill('주소', '서울시 중구 세종대로 110')
  await press('22,000원 결제하기')
  return router
}

test('운송장이 비어 있는 주문은 아직 없다고 보여준다', async () => {
  server.use(
    http.get('/api/me/orders/:id', () =>
      HttpResponse.json({
        id: 'o1', createdAt: '2026-12-01T00:00:00Z', status: 'PAID', lines: [], total: 3000, shippingFee: 3000, refunded: 0,
        destination: { recipient: '데모회원', phone: '010', postcode: '04524', address: '서울', detail: '', memo: '' },
        shipment: { carrier: null, trackingNumber: null, shippedAt: null, deliveredAt: null },
      }),
    ),
  )
  renderAt('/mypage/orders/o1')
  expect(await screen.findByText('아직 운송장이 없어요')).toBeInTheDocument()
})

test('재고 예약에서 실패해 수량만 오면 안내와 장바구니 링크를 보여준다', async () => {
  server.use(
    http.post('/api/checkouts/:id/payment-attempts', () =>
      HttpResponse.json({ code: 'INSUFFICIENT_STOCK', message: '구매 가능한 수량을 확인해 주세요.', details: 0 }, { status: 409 }),
    ),
  )
  await submitOrder()
  expect(await screen.findByRole('alert')).toHaveTextContent('구매 가능한 수량을 확인해 주세요.')
  expect(screen.getByRole('link', { name: '장바구니 수정' })).toBeInTheDocument()
})

test('결제 중에 로그인이 풀리면 로그인 화면으로 보낸다', async () => {
  server.use(
    http.patch('/api/checkouts/:id', () => {
      signOutMock()
      return HttpResponse.json({ code: 'AUTH_REQUIRED' }, { status: 401 })
    }),
  )
  const router = await submitOrder()
  await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
})

test('없는 주문의 결제 결과는 찾을 수 없다고 알려준다', async () => {
  renderAt('/checkout/nope/result')
  expect(await screen.findByRole('heading', { name: '주문서를 찾을 수 없어요' })).toBeInTheDocument()
})

test('주문에 실패한 안내는 장바구니를 고치면 사라진다', async () => {
  localStorage.setItem('mockCart', JSON.stringify({ u1: [{ optionId: 'p01-navy-M', quantity: 2, selected: true, addedPrice: 19000 }] }))
  server.use(http.post('/api/checkouts', () => HttpResponse.json({ code: 'X', message: '다시 확인해 주세요' }, { status: 409 })))
  renderAt('/cart')
  await press('주문하기')
  expect(await screen.findByRole('alert')).toHaveTextContent('다시 확인해 주세요')
  await press('수량 줄이기')
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
})
