import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { server } from '../../mocks/server'
import { renderAt } from '../../test/renderAt'

vi.mock('@google/model-viewer', () => ({}))

const cards = async () => within(await screen.findByRole('list', { name: '상품 목록' })).getAllByRole('listitem')
const params = (router: ReturnType<typeof renderAt>) => new URLSearchParams(router.state.location.search)
const choose = async (label: string, option: string) =>
  userEvent.selectOptions(await screen.findByLabelText(label), await screen.findByRole('option', { name: option }))

test('전체 상품을 12개씩 보여주고 페이지를 넘긴다', async () => {
  const router = renderAt('/products')
  expect(await screen.findByRole('heading', { name: '전체 상품' })).toBeInTheDocument()
  expect(await screen.findByText('상품 34개')).toBeInTheDocument()
  expect(await cards()).toHaveLength(12)
  expect(screen.getByText('1 / 3')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '이전' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: '다음' }))
  expect(await screen.findByText('2 / 3')).toBeInTheDocument()
  expect(params(router).get('page')).toBe('2')
})

test('분류를 바꾸면 첫 페이지로 가고 제목과 개수가 바뀐다', async () => {
  const router = renderAt('/products?page=2')
  await choose('분류', '상의')
  expect(await screen.findByRole('heading', { name: '상의' })).toBeInTheDocument()
  expect(await screen.findByText('상품 7개')).toBeInTheDocument()
  expect(router.state.location.search).toBe('?category=top')
})

test('정렬, 색상, 사이즈, 품절 제외가 주소에 남는다', async () => {
  const router = renderAt('/products?category=top')
  await choose('정렬', '낮은 가격순')
  await choose('색상', 'navy')
  await choose('사이즈', 'M')
  await userEvent.click(screen.getByRole('checkbox', { name: '품절 제외' }))
  await waitFor(() => expect(Object.fromEntries(params(router))).toEqual({
    category: 'top', sort: 'price-asc', color: 'navy', size: 'M', inStock: 'true',
  }))
  const first = (await cards())[0]!
  await waitFor(() => expect(within(first).queryByText('품절')).not.toBeInTheDocument())
})

test('가격 범위를 적용하고, 거꾸로 넣으면 알려준다', async () => {
  const router = renderAt('/products')
  await userEvent.type(await screen.findByLabelText('최소 가격'), '90000')
  await userEvent.type(screen.getByLabelText('최대 가격'), '1000')
  await userEvent.click(screen.getByRole('button', { name: '적용' }))
  expect(screen.getByRole('alert')).toHaveTextContent('가격 범위를 확인해 주세요')
  expect(router.state.location.search).toBe('')
  await userEvent.clear(screen.getByLabelText('최대 가격'))
  await userEvent.click(screen.getByRole('button', { name: '적용' }))
  expect(router.state.location.search).toBe('?minPrice=90000')
})

test('결과가 없으면 필터를 초기화할 수 있다', async () => {
  const router = renderAt('/products?minPrice=999999')
  expect(await screen.findByText('조건에 맞는 상품이 없어요')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: '필터 초기화' }))
  expect(await screen.findByText('상품 34개')).toBeInTheDocument()
  expect(router.state.location.search).toBe('')
})

test('상세에 갔다가 돌아오면 조건과 페이지가 그대로다', async () => {
  const router = renderAt('/products?sort=price-desc&page=2')
  await userEvent.click(within((await cards())[0]!).getByRole('link'))
  expect(router.state.location.pathname).toMatch(/^\/products\/p/)
  await router.navigate(-1)
  expect(await screen.findByText('2 / 3')).toBeInTheDocument()
  expect(router.state.location.search).toBe('?sort=price-desc&page=2')
})

test('필터 목록을 못 받으면 색상·사이즈만 숨긴다', async () => {
  server.use(http.get('/api/products/filters', () => new HttpResponse(null, { status: 404 })))
  renderAt('/products')
  expect(await screen.findByText('상품 34개')).toBeInTheDocument()
  expect(screen.queryByLabelText('색상')).not.toBeInTheDocument()
  expect(screen.getByLabelText('정렬')).toBeInTheDocument()
})

test('검색어가 없으면 입력 안내만 보여준다', async () => {
  renderAt('/search?q=%20%20')
  expect(await screen.findByText('검색어를 입력해 주세요')).toBeInTheDocument()
  expect(screen.queryByRole('list', { name: '상품 목록' })).not.toBeInTheDocument()
})

test('헤더에서 검색하면 결과가 관련도순으로 나온다', async () => {
  const router = renderAt('/')
  await userEvent.type(screen.getByRole('searchbox', { name: '상품 검색' }), '셔츠{Enter}')
  expect(await screen.findByRole('heading', { name: '‘셔츠’ 검색 결과' })).toBeInTheDocument()
  expect(params(router).get('q')).toBe('셔츠')
  expect(screen.getByRole('searchbox', { name: '상품 검색' })).toHaveValue('셔츠')
  expect(screen.getByLabelText('정렬')).toHaveDisplayValue('관련도순')
})

test('검색 화면에서 검색어를 고치면 필터는 두고 첫 페이지로 간다', async () => {
  const router = renderAt('/search?q=%EC%85%94%EC%B8%A0&sort=price-asc&page=2')
  const box = await screen.findByRole('searchbox', { name: '상품 검색' })
  await userEvent.click(screen.getByRole('button', { name: '검색어 지우기' }))
  expect(box).toHaveValue('')
  await userEvent.type(box, '니트{Enter}')
  expect(await screen.findByRole('heading', { name: '‘니트’ 검색 결과' })).toBeInTheDocument()
  expect(Object.fromEntries(params(router))).toEqual({ q: '니트', sort: 'price-asc' })
})

test('검색 결과가 없으면 검색어를 바꾸라고 알린다', async () => {
  renderAt('/search?q=zzzz')
  expect(await screen.findByText('조건에 맞는 상품이 없어요')).toBeInTheDocument()
  expect(screen.getByText('다른 검색어로 찾아보세요')).toBeInTheDocument()
})

test('음수나 소수 가격은 보내지 않고 알려준다', async () => {
  const router = renderAt('/products')
  await userEvent.type(await screen.findByLabelText('최소 가격'), '-1000')
  await userEvent.click(screen.getByRole('button', { name: '적용' }))
  expect(screen.getByRole('alert')).toHaveTextContent('가격 범위를 확인해 주세요')
  await userEvent.clear(screen.getByLabelText('최소 가격'))
  await userEvent.type(screen.getByLabelText('최소 가격'), '1.5')
  await userEvent.click(screen.getByRole('button', { name: '적용' }))
  expect(screen.getByRole('alert')).toBeInTheDocument()
  expect(router.state.location.search).toBe('')
})
