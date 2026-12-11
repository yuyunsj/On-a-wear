import { render } from '@testing-library/react'
import { useLayoutEffect } from 'react'
import { CategoryTabs } from './CategoryTabs'

function ScrollOnLeave({ left }: { left: boolean }) {
  useLayoutEffect(() => {
    if (left) window.dispatchEvent(new Event('scroll'))
  }, [left])
  return null
}

const screenWith = (left: boolean) => (
  <>
    {!left && <CategoryTabs categories={[]} selected="" onSelect={() => {}} />}
    <ScrollOnLeave left={left} />
  </>
)

test('화면을 떠나는 순간의 스크롤에도 오류가 없다', () => {
  const errors: string[] = []
  const record = (event: ErrorEvent) => {
    errors.push(event.message)
    event.preventDefault()
  }
  window.addEventListener('error', record)
  const { rerender } = render(screenWith(false))
  rerender(screenWith(true))
  window.removeEventListener('error', record)
  expect(errors).toEqual([])
})
