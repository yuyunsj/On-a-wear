import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { DEMO, signInAs } from '../../mocks/account'
import { server } from '../../mocks/server'
import { renderAt } from '../../test/renderAt'

vi.mock('@google/model-viewer', () => ({}))

const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))
const fill = async (label: string, value: string) => userEvent.type(await screen.findByLabelText(label), value)

beforeEach(() => {
  signInAs(DEMO.email)
  localStorage.setItem('mockCart', JSON.stringify({ u1: [{ optionId: 'p01-navy-M', quantity: 1, selected: true, addedPrice: 19000 }] }))
})

async function openCheckout() {
  const router = renderAt('/cart')
  await press('주문하기')
  await screen.findByRole('heading', { name: '주문·결제' })
  return router
}

async function fillShipping() {
  await fill('주문자 연락처', '010-1111-2222')
  await fill('받는 사람 연락처', '010-3333-4444')
  await fill('우편번호', '04524')
  await fill('주소', '서울시 중구 세종대로 110')
}

async function pay(outcome: string) {
  const router = await openCheckout()
  await fillShipping()
  await press('22,000원 결제하기')
  await press(outcome)
  return router
}

test('장바구니에서 주문하면 주문서에 상품과 회원정보가 채워진다', async () => {
  const router = await openCheckout()
  expect(router.state.location.pathname).toMatch(/^\/checkout\/[^/]+$/)
  expect(screen.getByText('베이직 티셔츠')).toBeInTheDocument()
  expect(screen.getByLabelText('주문자 이름')).toHaveValue('데모회원')
  expect(screen.getByLabelText('주문자 이메일')).toHaveValue(DEMO.email)
  expect(screen.getByText('최종 결제 금액').nextSibling).toHaveTextContent('22,000원')
})

test('필수 항목이 비면 항목마다 알려주고 결제로 넘어가지 않는다', async () => {
  const router = await openCheckout()
  await press('22,000원 결제하기')
  expect(await screen.findByText('우편번호 5자리를 입력해 주세요')).toBeInTheDocument()
  expect(screen.getByText('주소를 입력해 주세요')).toBeInTheDocument()
  expect(router.state.location.pathname).not.toMatch(/pay$/)
})

test('결제를 승인하면 주문이 만들어지고 장바구니에서 빠진다', async () => {
  const router = await pay('결제 승인')
  expect(await screen.findByRole('heading', { name: '주문이 완료됐어요' })).toBeInTheDocument()
  expect(router.state.location.pathname).toMatch(/result$/)
  expect(await screen.findByText(/베이직 티셔츠/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '장바구니' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: '주문 상세 보기' }))
  expect(await screen.findByText('서울시 중구 세종대로 110', { exact: false })).toBeInTheDocument()
  expect(router.state.location.pathname).toMatch(/^\/mypage\/orders\//)
})

test('결제에 실패하면 입력한 값 그대로 다시 시도할 수 있다', async () => {
  await pay('결제 실패')
  expect(await screen.findByRole('heading', { name: '결제에 실패했어요' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: '다시 결제하기' }))
  expect(await screen.findByLabelText('우편번호')).toHaveValue('04524')
  expect(screen.getByRole('link', { name: '장바구니 1개' })).toBeInTheDocument()
})

test('금액이 바뀌면 새 금액을 보여주고 다시 확인받는다', async () => {
  const router = await openCheckout()
  const id = router.state.location.pathname.split('/')[2]!
  server.use(
    http.post('/api/checkouts/:id/payment-attempts', async () => {
      const saved = JSON.parse(localStorage.getItem('mockCheckout')!).checkouts[id]
      const details = { ...saved, itemsTotal: 21000, total: 24000, quoteVersion: saved.quoteVersion + 1 }
      return HttpResponse.json({ code: 'QUOTE_CHANGED', message: '', details }, { status: 409 })
    }),
  )
  await fillShipping()
  await press('22,000원 결제하기')
  expect(await screen.findByRole('alert')).toHaveTextContent('금액이 바뀌었어요')
  expect(screen.getByRole('button', { name: '24,000원 결제하기' })).toBeEnabled()
  expect(router.state.location.pathname).toBe(`/checkout/${id}`)
})

test('재고가 모자라면 가능 수량과 장바구니 수정 링크를 보여준다', async () => {
  server.use(
    http.post('/api/checkouts/:id/payment-attempts', () =>
      HttpResponse.json({ code: 'INSUFFICIENT_STOCK', message: '', details: { optionId: 'p01-navy-M', available: 0 } }, { status: 409 }),
    ),
  )
  await openCheckout()
  await fillShipping()
  await press('22,000원 결제하기')
  expect(await screen.findByRole('alert')).toHaveTextContent('베이직 티셔츠 구매 가능 수량은 0개예요')
  expect(screen.getByRole('link', { name: '장바구니 수정' })).toHaveAttribute('href', '/cart')
})

test('확인 중인 결제는 상태를 다시 물어 확정되면 바뀐다', async () => {
  let status = 'PENDING'
  server.use(
    http.get('/api/checkouts/:id/payment-status', () =>
      HttpResponse.json({ checkoutId: 'c1', attemptId: 'a1', provider: 'demo', status, orderId: null, amount: 22000, currency: 'KRW', retryable: false, expiresAt: '2030-01-01T00:00:00Z' }),
    ),
  )
  renderAt('/checkout/c1/result')
  expect(await screen.findByRole('heading', { name: '결제를 확인하고 있어요' })).toBeInTheDocument()
  status = 'CANCELLED'
  expect(await screen.findByRole('heading', { name: '결제를 취소했어요' }, { timeout: 4000 })).toBeInTheDocument()
}, 10000)

test('주문 시간이 지나면 장바구니로 안내한다', async () => {
  server.use(
    http.get('/api/checkouts/:id/payment-status', () =>
      HttpResponse.json({ checkoutId: 'c1', attemptId: null, provider: null, status: 'EXPIRED', orderId: null, amount: 22000, currency: 'KRW', retryable: false, expiresAt: '2020-01-01T00:00:00Z' }),
    ),
  )
  renderAt('/checkout/c1/result')
  expect(await screen.findByRole('heading', { name: '주문 시간이 지났어요' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '장바구니로' })).toHaveAttribute('href', '/cart')
})
