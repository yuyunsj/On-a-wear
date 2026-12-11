import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DEMO, signInAs } from '../../mocks/account'
import { renderAt } from '../../test/renderAt'

vi.mock('@google/model-viewer', () => ({}))

const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))

async function addShirt(color: string, size: string, times = 1) {
  await press(color)
  await press(size)
  for (let i = 1; i < times; i++) await press('수량 늘리기')
  await press('장바구니 담기')
}

const asMember = () => signInAs(DEMO.email)

const amount = (label: string) => screen.getByText(label).nextSibling

test('옵션과 수량을 골라 담으면 장바구니에 금액이 계산된다', async () => {
  asMember()
  const router = renderAt('/products/p01')
  await addShirt('navy', 'M', 2)
  expect(await screen.findByText('장바구니에 담았어요')).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: '장바구니 2개' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: '장바구니 보기' }))
  expect(router.state.location.pathname).toBe('/cart')
  const row = within(await screen.findByRole('listitem'))
  expect(row.getByText('navy / M')).toBeInTheDocument()
  expect(row.getByText('38,000원')).toBeInTheDocument()
  expect(amount('선택 상품 합계')).toHaveTextContent('38,000원')
  expect(amount('배송비')).toHaveTextContent('3,000원')
  expect(amount('결제 예정 금액')).toHaveTextContent('41,000원')
})

test('재고보다 많이 담으면 가능한 수량을 알려준다', async () => {
  asMember()
  renderAt('/products/p01')
  await addShirt('navy', 'S')
  await screen.findByText('장바구니에 담았어요')
  await press('장바구니 담기')
  expect(await screen.findByRole('alert')).toHaveTextContent('구매 가능 수량은 1개예요')
})

test('수량 변경, 선택 해제, 삭제가 된다', async () => {
  asMember()
  const router = renderAt('/products/p01')
  await addShirt('navy', 'M')
  await screen.findByText('장바구니에 담았어요')
  await router.navigate('/cart')
  await screen.findByRole('heading', { name: '장바구니' })
  await press('수량 늘리기')
  await waitFor(() => expect(amount('선택 상품 합계')).toHaveTextContent('38,000원'))
  await userEvent.click(screen.getByRole('checkbox', { name: '전체 선택' }))
  await waitFor(() => expect(amount('결제 예정 금액')).toHaveTextContent('0원'))
  expect(screen.getByRole('button', { name: '주문하기' })).toBeDisabled()
  await press('삭제')
  expect(await screen.findByText('장바구니가 비어 있어요')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '쇼핑 계속하기' })).toHaveAttribute('href', '/')
})

test('비회원이 담으려 하면 로그인하라고 알리고, 로그인하면 보던 상품으로 돌아온다', async () => {
  const router = renderAt('/products/p01')
  await addShirt('navy', 'M')
  const dialog = within(await screen.findByRole('dialog', { name: '로그인이 필요해요' }))
  expect(screen.queryByText('장바구니에 담았어요')).not.toBeInTheDocument()
  await userEvent.click(dialog.getByRole('link', { name: '로그인' }))
  await userEvent.type(await screen.findByLabelText('이메일'), DEMO.email)
  await userEvent.type(screen.getByLabelText('비밀번호'), DEMO.password)
  await press('로그인')
  await waitFor(() => expect(router.state.location.pathname).toBe('/products/p01'))
})

test('비회원이 장바구니를 열면 로그인으로 보낸다', async () => {
  const router = renderAt('/cart')
  await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  expect(new URLSearchParams(router.state.location.search).get('redirect')).toBe('/cart')
})

test('회원이 주문하면 결제는 아직 준비 중이라고 알린다', async () => {
  signInAs(DEMO.email)
  const router = renderAt('/products/p01')
  await addShirt('navy', 'M')
  await screen.findByText('장바구니에 담았어요')
  await router.navigate('/cart')
  await screen.findByRole('heading', { name: '장바구니' })
  await press('주문하기')
  expect(await screen.findByText(/주문·결제는 다음 단계/)).toBeInTheDocument()
})
