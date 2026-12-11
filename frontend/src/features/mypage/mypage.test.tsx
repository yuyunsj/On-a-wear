import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DEMO, signInAs, signOutMock } from '../../mocks/account'
import { renderAt } from '../../test/renderAt'

const rows = async () => within(await screen.findByRole('list', { name: '주문 내역' })).getAllByRole('listitem')
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

test('주문 내역을 최신순으로 보여준다', async () => {
  signInAs(DEMO.email)
  renderAt('/mypage')
  const items = await rows()
  expect(items).toHaveLength(4)
  expect(items[0]).toHaveTextContent('결제 완료')
  expect(items[1]).toHaveTextContent('배송 중')
  expect(items[2]).toHaveTextContent('배송 완료')
  expect(items[3]).toHaveTextContent('취소됨')
})

test('주문이 없으면 상품 보기를 준다', async () => {
  signInAs('empty@onawear.test')
  renderAt('/mypage')
  expect(await screen.findByText('아직 주문이 없어요')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '상품 보기' })).toHaveAttribute('href', '/')
})

test('주문 상세에 품목, 금액, 배송지, 운송장을 보여준다', async () => {
  signInAs(DEMO.email)
  renderAt('/mypage')
  await userEvent.click(within((await rows())[1]!).getByRole('link'))
  expect(await screen.findByRole('heading', { name: '주문 상세' })).toBeInTheDocument()
  expect(await screen.findByText('치노 팬츠')).toBeInTheDocument()
  expect(screen.getByText(/한진택배/)).toHaveTextContent('1234567890')
  expect(screen.getByText('서울시 중구 세종대로 110 101호')).toBeInTheDocument()
  expect(screen.getByText('총 결제 금액').nextSibling).toHaveTextContent('47,000원')
})

test('볼 수 없는 주문은 내역으로 돌아가게 한다', async () => {
  signInAs(DEMO.email)
  renderAt('/mypage/orders/nope')
  expect(await screen.findByText('주문을 찾을 수 없어요')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '주문 내역으로' })).toHaveAttribute('href', '/mypage')
})

test('이름과 연락처를 고치면 저장된다', async () => {
  signInAs(DEMO.email)
  renderAt('/mypage/profile')
  const name = await screen.findByLabelText('이름')
  expect(name).toHaveValue('데모회원')
  expect(screen.getByText(DEMO.email)).toBeInTheDocument()
  await userEvent.clear(name)
  await userEvent.type(name, '바꾼이름')
  await userEvent.type(screen.getByLabelText('연락처'), '010-0000-0000')
  await press('저장')
  expect(await screen.findByText('저장했어요')).toBeInTheDocument()
  expect(JSON.parse(localStorage.getItem('mockAccount')!).users[0]).toMatchObject({ name: '바꾼이름', phone: '010-0000-0000' })
})

test('로그아웃하면 홈으로 가고 헤더가 로그인으로 바뀐다', async () => {
  signInAs(DEMO.email)
  const router = renderAt('/mypage/profile')
  await userEvent.click(await screen.findByRole('button', { name: '로그아웃' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  expect(await screen.findByRole('link', { name: '로그인' })).toBeInTheDocument()
})

test('탈퇴는 비밀번호가 맞아야 하고, 하면 홈으로 간다', async () => {
  signInAs('empty@onawear.test')
  const router = renderAt('/mypage/profile')
  await userEvent.type(await screen.findByLabelText('비밀번호 확인'), 'wrong-password')
  await press('회원 탈퇴')
  expect(await screen.findByText('비밀번호를 확인해 주세요')).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/mypage/profile')
  await userEvent.clear(screen.getByLabelText('비밀번호 확인'))
  await userEvent.type(screen.getByLabelText('비밀번호 확인'), DEMO.password)
  await press('회원 탈퇴')
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  expect(await screen.findByRole('link', { name: '로그인' })).toBeInTheDocument()
})

test('진행 중인 주문 때문에 탈퇴할 수 없으면 안내하고 마이페이지에 남는다', async () => {
  signInAs(DEMO.email)
  const router = renderAt('/mypage/profile')
  await userEvent.type(await screen.findByLabelText('비밀번호 확인'), DEMO.password)
  await press('회원 탈퇴')
  expect(await screen.findByText('진행 중인 주문이나 처리가 끝난 뒤 탈퇴해 주세요.')).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/mypage/profile')
})

test('쓰는 중에 세션이 끝나면 로그인 화면으로 보낸다', async () => {
  signInAs(DEMO.email)
  const router = renderAt('/mypage/profile')
  await screen.findByLabelText('이름')
  signOutMock()
  await userEvent.click(screen.getByRole('link', { name: '주문 내역' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
})

test('저장하려는데 세션이 끝났으면 오류 화면 없이 로그인으로 보낸다', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
  signInAs(DEMO.email)
  const router = renderAt('/mypage/profile')
  await screen.findByLabelText('이름')
  signOutMock()
  await press('저장')
  await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  expect(errors).not.toHaveBeenCalled()
  errors.mockRestore()
})
