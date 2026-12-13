import { screen } from '@testing-library/react'
import { renderAt } from '../test/renderAt'

test('없는 주소는 안내와 홈 링크를 보여준다', async () => {
  renderAt('/nope')
  expect(await screen.findByText('페이지를 찾을 수 없습니다')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '홈으로' })).toHaveAttribute('href', '/')
})

test('고객지원 페이지를 보여준다', async () => {
  renderAt('/support')
  expect(await screen.findByRole('heading', { name: '고객지원' })).toBeInTheDocument()
})
