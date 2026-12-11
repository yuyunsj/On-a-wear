import { type PointerEvent, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

const slides = [
  { title: '매일 입는 기본', action: '전체 상품 보기', to: '/products', background: 'bg-neutral-900' },
  { title: '겨울 아우터', action: '아우터 보기', to: '/products?category=outer', background: 'bg-slate-700' },
  { title: '새 신발', action: '신발 보기', to: '/products?category=shoes', background: 'bg-stone-600' },
]

const SWIPE_DISTANCE = 50
const arrow = 'absolute top-1/2 hidden size-10 -translate-y-1/2 rounded-full bg-white/15 text-white hover:bg-white/30 md:block'

export function HeroCarousel() {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const startX = useRef<number | null>(null)
  const swiped = useRef(false)

  const move = (step: number) => setIndex((current) => (current + step + slides.length) % slides.length)

  useEffect(() => {
    if (paused || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const timer = setTimeout(() => move(1), 5000)
    return () => clearTimeout(timer)
  }, [index, paused])

  function release(event: PointerEvent) {
    if (startX.current === null) return
    const distance = event.clientX - startX.current
    startX.current = null
    swiped.current = Math.abs(distance) > SWIPE_DISTANCE
    if (swiped.current) move(distance < 0 ? 1 : -1)
  }

  return (
    <section
      aria-label="주요 배너"
      className="relative touch-pan-y overflow-hidden rounded-lg select-none"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onPointerDown={(event) => {
        startX.current = event.clientX
        swiped.current = false
      }}
      onPointerUp={release}
      onClickCapture={(event) => {
        if (swiped.current) event.preventDefault()
        swiped.current = false
      }}
    >
      <div
        className="flex transition-transform duration-700 ease-out motion-reduce:transition-none"
        style={{ transform: `translateX(-${index * 100}%)` }}
      >
        {slides.map((slide, i) => (
          <Link
            key={slide.title}
            to={slide.to}
            draggable={false}
            inert={i !== index}
            aria-hidden={i !== index}
            className={`w-full shrink-0 px-6 py-16 text-white md:px-20 md:py-24 ${slide.background}`}
          >
            <p className="text-xs tracking-widest text-white/50">ON-A-WEAR</p>
            <h1 className="mt-3 text-3xl font-bold md:text-5xl">{slide.title}</h1>
            <p className="mt-3 text-sm text-white/70">{slide.action} →</p>
          </Link>
        ))}
      </div>
      <button type="button" aria-label="이전 배너" onClick={() => move(-1)} className={`${arrow} left-4`}>‹</button>
      <button type="button" aria-label="다음 배너" onClick={() => move(1)} className={`${arrow} right-4`}>›</button>
      <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1">
        {slides.map((slide, i) => (
          <button
            key={slide.title}
            type="button"
            aria-label={`${i + 1}번 배너 보기`}
            aria-current={i === index}
            onClick={() => setIndex(i)}
            className="group p-1"
          >
            <span className="block h-1.5 w-1.5 rounded-full bg-white/40 transition-all group-aria-[current=true]:w-6 group-aria-[current=true]:bg-white" />
          </button>
        ))}
      </div>
    </section>
  )
}
