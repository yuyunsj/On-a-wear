import { type MouseEvent, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { ProductSummary } from '../api/types'
import { ModelViewer } from './ModelViewer'
import { Price } from './Price'
import { ProductImage } from './ProductImage'
import { WishButton } from './WishButton'

const DRAG_DISTANCE = 5

export function ProductCard({ product }: { product: ProductSummary }) {
  const [hovered, setHovered] = useState(false)
  const start = useRef<{ x: number; y: number } | null>(null)

  function ignoreDrag(event: MouseEvent) {
    const from = start.current
    start.current = null
    if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > DRAG_DISTANCE) event.preventDefault()
  }

  return (
    <div
      className="group relative"
      onPointerEnter={(event) => event.pointerType === 'mouse' && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
    <Link
      to={`/products/${product.id}`}
      draggable={false}
      className="block"
      onPointerDownCapture={(event) => (start.current = { x: event.clientX, y: event.clientY })}
      onClick={ignoreDrag}
    >
      <div className="relative overflow-hidden rounded-md">
        <div className="transition-transform duration-300 group-hover:scale-105">
          <ProductImage src={product.image} alt={product.name} />
        </div>
        {product.modelUrl && hovered && <ModelViewer src={product.modelUrl} alt={`${product.name} 3D 모델`} />}
        {product.modelUrl && (
          <span className="absolute top-2 right-2 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-semibold">3D</span>
        )}
      </div>
      <p className="mt-2 text-sm">{product.name}</p>
      <p className="mt-1 text-sm font-semibold">
        <Price price={product.price} originalPrice={product.originalPrice} />
        {product.soldOut && <span className="ml-2 font-normal text-red-600">품절</span>}
      </p>
    </Link>
      <WishButton id={product.id} name={product.name} className="absolute top-2 left-2" />
    </div>
  )
}
