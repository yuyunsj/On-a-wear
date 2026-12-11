import { act, render, screen } from '@testing-library/react'
import { Reveal } from './Reveal'

afterEach(() => vi.unstubAllGlobals())

test('화면에 들어오면 나타난다', () => {
  let enter = () => {}
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        enter = () => callback([{ isIntersecting: true }])
      }
      observe() {}
      disconnect() {}
    },
  )
  render(<Reveal>내용</Reveal>)
  expect(screen.getByText('내용')).toHaveAttribute('data-shown', 'false')
  act(() => enter())
  expect(screen.getByText('내용')).toHaveAttribute('data-shown', 'true')
})

test('지원하지 않는 브라우저에서는 처음부터 보인다', () => {
  render(<Reveal>내용</Reveal>)
  expect(screen.getByText('내용')).toHaveAttribute('data-shown', 'true')
})
