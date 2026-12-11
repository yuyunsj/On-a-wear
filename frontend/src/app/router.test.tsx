import { screen } from '@testing-library/react'
import { renderAt } from '../test/renderAt'

test('없는 주소는 안내와 홈 링크를 보여준다', async () => {
  renderAt('/nope')
  expect(await screen.findByText('페이지를 찾을 수 없습니다')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '홈으로' })).toHaveAttribute('href', '/')
})

test('고객지원 링크는 준비 중 안내로 간다', async () => {
  renderAt('/support')
  expect(await screen.findByText('준비 중입니다')).toBeInTheDocument()
})
