import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { server } from '../../mocks/server'
import { renderAt } from '../../test/renderAt'

afterEach(() => vi.unstubAllGlobals())

const feed = async () => within(await screen.findByRole('region', { name: '전체 상품' }))
const cards = async () => (await feed()).queryAllByRole('link')
const more = async () => (await feed()).findByRole('button', { name: '더 보기' })

test('12개씩 이어 붙이고 끝나면 알려준다', async () => {
  renderAt('/')
  await waitFor(async () => expect(await cards()).toHaveLength(12))
  await userEvent.click(await more())
  await waitFor(async () => expect(await cards()).toHaveLength(24))
  await userEvent.click(await more())
  expect(await screen.findByText('모든 상품을 다 봤어요')).toBeInTheDocument()
  expect(await cards()).toHaveLength(34)
  expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
})

test('끝까지 내리면 버튼을 누르지 않아도 다음 상품이 붙는다', async () => {
  const observers = new Set<() => void>()
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      notify: () => void
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        this.notify = () => callback([{ isIntersecting: true }])
      }
      observe() {
        observers.add(this.notify)
      }
      disconnect() {
        observers.delete(this.notify)
      }
    },
  )
  renderAt('/')
  await more()
  act(() => observers.forEach((notify) => notify()))
  await waitFor(async () => expect(await cards()).toHaveLength(24))
})

test('다음 상품 조회에 실패하면 본 상품은 두고 다시 시도를 준다', async () => {
  renderAt('/')
  const button = await more()
  server.use(http.get('/api/products', () => HttpResponse.error(), { once: true }))
  await userEvent.click(button)
  await userEvent.click(await screen.findByRole('button', { name: '다시 시도' }))
  await waitFor(async () => expect(await cards()).toHaveLength(24))
})

const tabs = async () => within(await screen.findByRole('navigation', { name: '카테고리 바로가기' }))

test('카테고리 탭을 고르면 그 상품만 보여주고 목록으로 내려간다', async () => {
  const scrollIntoView = vi.fn()
  Element.prototype.scrollIntoView = scrollIntoView
  renderAt('/')
  await userEvent.click(await (await tabs()).findByRole('button', { name: '신발' }))
  const shoes = within(await screen.findByRole('region', { name: '신발' }))
  await waitFor(() => expect(shoes.getAllByRole('link')).toHaveLength(7))
  expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' })
  expect((await tabs()).getByRole('button', { name: '신발' })).toHaveAttribute('aria-pressed', 'true')
  await userEvent.click((await tabs()).getByRole('button', { name: '전체' }))
  await waitFor(async () => expect(await cards()).toHaveLength(12))
})

test('탭 위치를 지나 내려가면 작게 모이고 맨 위로 버튼이 생긴다', async () => {
  const scrollTo = vi.fn()
  vi.stubGlobal('scrollTo', scrollTo)
  renderAt('/')
  const nav = await screen.findByRole('navigation', { name: '카테고리 바로가기' })
  expect(nav).toHaveAttribute('data-stuck', 'false')
  expect(screen.queryByRole('button', { name: '맨 위로' })).not.toBeInTheDocument()
  nav.previousElementSibling!.getBoundingClientRect = () => ({ top: -1 }) as DOMRect
  fireEvent.scroll(window)
  expect(nav).toHaveAttribute('data-stuck', 'true')
  await userEvent.click(screen.getByRole('button', { name: '맨 위로' }))
  expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
})

test('할인 상품은 목록에 할인율이 보인다', async () => {
  renderAt('/')
  await waitFor(async () => expect((await feed()).getAllByText(/^\d+%$/).length).toBeGreaterThan(0))
})
