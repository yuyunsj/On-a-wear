import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DEMO, signInAs } from '../../mocks/account'
import { renderAt } from '../../test/renderAt'

vi.mock('@google/model-viewer', () => ({}))

const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))

test('찜한 상품이 찜 목록에 나오고, 다시 누르면 빠진다', async () => {
  signInAs(DEMO.email)
  const router = renderAt('/products/p01')
  await press('베이직 티셔츠 찜하기')
  await userEvent.click(screen.getByRole('link', { name: '찜' }))
  expect(router.state.location.pathname).toBe('/wishlist')
  const list = within(await screen.findByRole('list', { name: '찜한 상품' }))
  expect(await list.findByText('베이직 티셔츠')).toBeInTheDocument()
  await press('베이직 티셔츠 찜하기')
  expect(await screen.findByText('찜한 상품이 없어요')).toBeInTheDocument()
})

test('판매가 끝난 찜 상품은 알려주고 지울 수 있다', async () => {
  signInAs(DEMO.email)
  localStorage.setItem('wishlist:u1', JSON.stringify(['p06']))
  renderAt('/wishlist')
  expect(await screen.findByText('판매가 끝난 상품이에요')).toBeInTheDocument()
  await press('삭제')
  expect(await screen.findByText('찜한 상품이 없어요')).toBeInTheDocument()
})

test('저장된 값이 깨져 있어도 화면은 열린다', async () => {
  signInAs(DEMO.email)
  localStorage.setItem('wishlist:u1', '{oops')
  renderAt('/wishlist')
  expect(await screen.findByText('찜한 상품이 없어요')).toBeInTheDocument()
})

test('비회원이 하트를 누르면 로그인하라고 알리고 저장하지 않는다', async () => {
  const router = renderAt('/products/p01')
  await press('베이직 티셔츠 찜하기')
  expect(await screen.findByRole('dialog', { name: '로그인이 필요해요' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '베이직 티셔츠 찜하기' })).toHaveAttribute('aria-pressed', 'false')
  await press('닫기')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/products/p01')
})
