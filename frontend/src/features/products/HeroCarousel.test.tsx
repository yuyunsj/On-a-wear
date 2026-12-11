import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { HeroCarousel } from './HeroCarousel'

const renderHero = () => render(<MemoryRouter><HeroCarousel /></MemoryRouter>)
const title = () => screen.getByRole('heading').textContent
const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms))

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('5초마다 다음 배너로 넘어가고 끝에서 처음으로 돈다', () => {
  renderHero()
  expect(title()).toBe('매일 입는 기본')
  tick(5000)
  expect(title()).toBe('겨울 아우터')
  tick(5000)
  tick(5000)
  expect(title()).toBe('매일 입는 기본')
})

test('마우스를 올려 두면 멈춘다', () => {
  renderHero()
  fireEvent.mouseEnter(screen.getByRole('region', { name: '주요 배너' }))
  tick(20000)
  expect(title()).toBe('매일 입는 기본')
})

test('버튼과 밀기로 넘긴다', () => {
  renderHero()
  fireEvent.click(screen.getByRole('button', { name: '이전 배너' }))
  expect(title()).toBe('새 신발')
  const region = screen.getByRole('region', { name: '주요 배너' })
  fireEvent.pointerDown(region, { clientX: 300 })
  fireEvent.pointerUp(region, { clientX: 100 })
  expect(title()).toBe('매일 입는 기본')
})

test('동작 줄이기를 켠 사용자에게는 자동으로 넘기지 않는다', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  renderHero()
  tick(20000)
  expect(title()).toBe('매일 입는 기본')
})
