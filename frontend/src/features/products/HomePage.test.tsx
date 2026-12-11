import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { server } from '../../mocks/server'
import { renderAt } from '../../test/renderAt'

test('카테고리 바로가기와 추천 상품 4개를 보여준다', async () => {
  renderAt('/')
  expect(await screen.findByRole('button', { name: '상의' })).toBeInTheDocument()
  expect(await screen.findByRole('heading', { name: '추천 상품' })).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: '추천 상품' })).getAllByRole('img')).toHaveLength(4)
})

test('추천 조회가 실패하면 추천 영역만 숨긴다', async () => {
  const hit = vi.fn()
  server.use(
    http.get('/api/recommendations/home', () => {
      hit()
      return new HttpResponse(null, { status: 500 })
    }),
  )
  renderAt('/')
  expect(await screen.findByRole('button', { name: '상의' })).toBeInTheDocument()
  await waitFor(() => expect(hit).toHaveBeenCalled())
  expect(screen.queryByRole('heading', { name: '추천 상품' })).not.toBeInTheDocument()
})

test('헤더에서 검색하면 검색 화면으로 간다', async () => {
  const router = renderAt('/')
  await userEvent.type(screen.getByRole('searchbox', { name: '상품 검색' }), '데님 & 셔츠{Enter}')
  expect(router.state.location.pathname).toBe('/search')
  expect(new URLSearchParams(router.state.location.search).get('q')).toBe('데님 & 셔츠')
})
