import { render } from '@testing-library/react'
import { Price } from './Price'

const text = (ui: React.ReactElement) => render(ui).container.textContent

test('정가가 판매가보다 높으면 할인율과 정가를 함께 보여준다', () => {
  const { container } = render(<Price price={19000} originalPrice={25000} />)
  expect(container.querySelector('del')).toHaveTextContent('25,000원')
  expect(container).toHaveTextContent('24%')
  expect(container).toHaveTextContent('19,000원')
})

test('정가가 없거나 할인이 1% 미만이면 판매가만 보여준다', () => {
  expect(text(<Price price={19000} />)).toBe('19,000원')
  expect(text(<Price price={19000} originalPrice={null} />)).toBe('19,000원')
  expect(text(<Price price={19000} originalPrice={19000} />)).toBe('19,000원')
  expect(text(<Price price={19000} originalPrice={19100} />)).toBe('19,000원')
})
