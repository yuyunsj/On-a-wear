import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useCategories } from '../features/products/api'

export function CategoryMenu({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { data: categories } = useCategories()
  const ref = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState(false)

  const close = () => {
    setHovered(false)
    onOpenChange(false)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close()
    const onPointer = (event: Event) => !ref.current?.contains(event.target as Node) && close()
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  })

  const links = [
    { to: '/products', name: '전체 상품' },
    ...(categories ?? []).map(({ id, name }) => ({ to: `/products?category=${id}`, name })),
  ]

  return (
    <div
      ref={ref}
      className="relative justify-self-start"
      onPointerEnter={(event) => {
        if (event.pointerType !== 'mouse' || open) return
        setHovered(true)
        onOpenChange(true)
      }}
      onPointerLeave={(event) => event.pointerType === 'mouse' && close()}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          if (hovered) return setHovered(false)
          onOpenChange(!open)
        }}
        className="text-sm"
      >
        카테고리
      </button>
      {open && (
        <div className="absolute top-full left-0 z-30 pt-3">
          <ul className="w-36 rounded-md border border-neutral-200 bg-white py-1 shadow-lg">
            {links.map((link) => (
              <li key={link.to}>
                <Link to={link.to} onClick={close} className="block px-4 py-2 text-sm hover:bg-neutral-100">
                  {link.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
