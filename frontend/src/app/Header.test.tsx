import { act, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderAt } from '../test/renderAt'

function scrollTo(y: number) {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true })
  act(() => void fireEvent.scroll(window))
}

afterEach(() => Object.defineProperty(window, 'scrollY', { value: 0, configurable: true }))

test('아래로 내리면 헤더가 숨고 올리면 다시 나온다', () => {
  renderAt('/support')
  const header = screen.getByRole('banner')
  scrollTo(400)
  expect(header).toHaveAttribute('data-hidden', 'true')
  scrollTo(300)
  expect(header).toHaveAttribute('data-hidden', 'false')
})

test('카테고리 메뉴는 눌러서 열고 Esc로 닫는다', async () => {
  renderAt('/support')
  const button = screen.getByRole('button', { name: '카테고리' })
  await userEvent.click(button)
  expect(button).toHaveAttribute('aria-expanded', 'true')
  expect(await screen.findByRole('link', { name: '아우터' })).toHaveAttribute('href', '/products?category=outer')
  expect(screen.getByRole('link', { name: '전체 상품' })).toHaveAttribute('href', '/products')
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('link', { name: '아우터' })).not.toBeInTheDocument()
})

test('메뉴에서 고르면 닫히고 이동한다', async () => {
  const router = renderAt('/support')
  await userEvent.click(screen.getByRole('button', { name: '카테고리' }))
  await userEvent.click(await screen.findByRole('link', { name: '신발' }))
  expect(router.state.location.search).toBe('?category=shoes')
  expect(screen.getByRole('button', { name: '카테고리' })).toHaveAttribute('aria-expanded', 'false')
})

test('홈에서는 분류 탭이 있으므로 헤더의 카테고리 버튼을 뺀다', async () => {
  renderAt('/')
  expect(await screen.findByRole('navigation', { name: '카테고리 바로가기' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '카테고리' })).not.toBeInTheDocument()
})

test('미인증이면 장바구니를 조회하지 않는다', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
  vi.stubGlobal('fetch', fetch)
  renderAt('/')
  await screen.findByRole('navigation', { name: '카테고리 바로가기' })
  expect(fetch.mock.calls.map(([path]) => path)).not.toContain('/api/cart')
})
