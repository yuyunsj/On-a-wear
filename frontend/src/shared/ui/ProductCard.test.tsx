import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render as renderUi, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createMemoryRouter, MemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { createQueryClient } from '../../app/queryClient'
import { ProductCard } from './ProductCard'

vi.mock('@google/model-viewer', () => ({}))

const withModel = { id: '1', name: '셔츠', price: 1, image: '/a.svg', soldOut: false, modelUrl: '/a.glb' }

function render(ui: ReactNode) {
  const client = createQueryClient(false)
  return renderUi(ui, { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> })
}

test('품절은 글자로 표시하고 이미지가 없으면 자리표시', () => {
  render(
    <MemoryRouter>
      <ProductCard product={{ id: '1', name: '셔츠', price: 39000, image: '', soldOut: true }} />
    </MemoryRouter>,
  )
  expect(screen.getByText('품절')).toBeInTheDocument()
  expect(screen.getByText('39,000원')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: '셔츠' })).toHaveAttribute('src', '/images/placeholder.svg')
})

test('마우스를 올린 동안에만 3D 모델을 띄운다', () => {
  const { container } = render(<MemoryRouter><ProductCard product={withModel} /></MemoryRouter>)
  const card = screen.getByRole('link')
  expect(screen.getByText('3D')).toBeInTheDocument()
  expect(container.querySelector('model-viewer')).toBeNull()
  fireEvent.pointerEnter(card, { pointerType: 'mouse' })
  expect(container.querySelector('model-viewer')).toHaveAttribute('src', '/a.glb')
  fireEvent.pointerLeave(card, { pointerType: 'mouse' })
  expect(container.querySelector('model-viewer')).toBeNull()
})

test('터치이거나 모델이 없으면 사진만 보여준다', () => {
  const { container, rerender } = render(<MemoryRouter><ProductCard product={withModel} /></MemoryRouter>)
  fireEvent.pointerEnter(screen.getByRole('link'), { pointerType: 'touch' })
  expect(container.querySelector('model-viewer')).toBeNull()
  rerender(<MemoryRouter><ProductCard product={{ ...withModel, modelUrl: null }} /></MemoryRouter>)
  fireEvent.pointerEnter(screen.getByRole('link'), { pointerType: 'mouse' })
  expect(container.querySelector('model-viewer')).toBeNull()
  expect(screen.queryByText('3D')).not.toBeInTheDocument()
})

test('끌어서 돌린 뒤에는 상세로 넘어가지 않고, 그냥 누르면 넘어간다', () => {
  const router = createMemoryRouter([{ path: '*', element: <ProductCard product={withModel} /> }])
  render(<RouterProvider router={router} />)
  const card = screen.getByRole('link')
  fireEvent.pointerDown(card, { clientX: 10, clientY: 10 })
  fireEvent.click(card, { clientX: 90, clientY: 10 })
  expect(router.state.location.pathname).toBe('/')
  fireEvent.pointerDown(card, { clientX: 10, clientY: 10 })
  fireEvent.click(card, { clientX: 11, clientY: 10 })
  expect(router.state.location.pathname).toBe('/products/1')
})
