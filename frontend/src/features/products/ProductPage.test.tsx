import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderAt } from '../../test/renderAt'

vi.mock('@google/model-viewer', () => ({}))

test('가격, 사이즈표, 안내와 추천 상품을 보여준다', async () => {
  renderAt('/products/p01')
  expect(await screen.findByRole('heading', { name: '베이직 티셔츠' })).toBeInTheDocument()
  expect(screen.getByText('25,000원')).toBeInTheDocument()
  expect(screen.getByRole('columnheader', { name: '가슴단면' })).toBeInTheDocument()
  expect(screen.getByText('면 100%')).toBeInTheDocument()
  expect(await screen.findByRole('heading', { name: '추천 상품' })).toBeInTheDocument()
  expect(document.querySelector('model-viewer')).not.toHaveAttribute('disable-zoom')
})

test('옵션을 고르기 전에는 담을 수 없다', async () => {
  renderAt('/products/p01')
  expect(await screen.findByRole('button', { name: '장바구니 담기' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'navy' }))
  await userEvent.click(screen.getByRole('button', { name: 'M' }))
  expect(screen.getByRole('button', { name: '장바구니 담기' })).toBeEnabled()
})

test('비공개 상품은 이용할 수 없다고 알린다', async () => {
  renderAt('/products/p06')
  expect(await screen.findByText('이용할 수 없는 상품입니다')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '상품 목록으로' })).toHaveAttribute('href', '/')
})

test('옵션이 없는 상품은 지금 살 수 없다고 알린다', async () => {
  renderAt('/products/p25')
  expect(await screen.findByText('지금은 구매할 수 없어요')).toBeInTheDocument()
})
