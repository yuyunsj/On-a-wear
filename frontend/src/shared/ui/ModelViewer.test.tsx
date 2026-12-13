import { fireEvent, render } from '@testing-library/react'
import { ModelViewer } from './ModelViewer'

test('model-viewer 오류 시 언마운트한다', () => {
  const { container } = render(<ModelViewer src="/coat.glb" alt="coat" />)
  const viewer = container.querySelector('model-viewer')
  expect(viewer).toBeInTheDocument()
  fireEvent.error(viewer!)
  expect(container.querySelector('model-viewer')).not.toBeInTheDocument()
})

test('src가 바뀌면 model-viewer를 다시 렌더링한다', () => {
  const { container, rerender } = render(<ModelViewer src="/coat.glb" alt="coat" />)
  expect(container.querySelector('model-viewer')).toHaveAttribute('src', '/coat.glb')
  fireEvent.error(container.querySelector('model-viewer')!)
  expect(container.querySelector('model-viewer')).not.toBeInTheDocument()
  rerender(<ModelViewer src="/shoes.glb" alt="shoes" />)
  expect(container.querySelector('model-viewer')).toHaveAttribute('src', '/shoes.glb')
})
