import { useEffect, useRef, useState } from 'react'
import type { Category } from '../../shared/api/types'

type Props = { categories: Category[]; selected: string; onSelect: (id: string) => void }

export function CategoryTabs({ categories, selected, onSelect }: Props) {
  const sentinel = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)

  useEffect(() => {
    const update = () => sentinel.current && setStuck(sentinel.current.getBoundingClientRect().top < 0)
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  return (
    <>
      <div ref={sentinel} />
      <nav
        aria-label="카테고리 바로가기"
        data-stuck={stuck}
        className="group pointer-events-none sticky top-0 z-10 mt-4 h-18 py-2 transition-[top] duration-300 motion-reduce:transition-none [header[data-hidden=false]~main_&]:top-24 md:[header[data-hidden=false]~main_&]:top-16"
      >
        <div className="pointer-events-auto mx-auto grid max-w-6xl grid-cols-5 gap-2 rounded-full border border-transparent transition-all duration-500 ease-[cubic-bezier(0.34,1.3,0.64,1)] group-data-[stuck=true]:max-w-md group-data-[stuck=true]:gap-1 group-data-[stuck=true]:border-neutral-200 group-data-[stuck=true]:bg-white/90 group-data-[stuck=true]:p-1 group-data-[stuck=true]:shadow-lg group-data-[stuck=true]:backdrop-blur motion-reduce:transition-none">
          {[{ id: '', name: '전체' }, ...categories].map(({ id, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={selected === id}
              onClick={() => onSelect(id)}
              className="rounded-full border border-neutral-200 py-4 text-sm whitespace-nowrap transition-all duration-500 hover:border-neutral-900 aria-pressed:border-neutral-900 aria-pressed:bg-neutral-900 aria-pressed:text-white group-data-[stuck=true]:border-transparent group-data-[stuck=true]:py-2 group-data-[stuck=true]:aria-pressed:border-neutral-900 motion-reduce:transition-none"
            >
              {name}
            </button>
          ))}
        </div>
      </nav>
      {stuck && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed right-4 bottom-4 z-10 rounded-full border border-neutral-200 bg-white px-4 py-3 text-xs shadow-lg hover:border-neutral-900"
        >
          맨 위로
        </button>
      )}
    </>
  )
}
