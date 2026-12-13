import { useRef, useState } from 'react'
import { useCategories, useRecommendations } from './api'
import { Link } from 'react-router'
import { ModelViewer } from '../../shared/ui/ModelViewer'
import { CatalogFeed } from './CatalogFeed'
import { CategoryTabs } from './CategoryTabs'
import { HeroCarousel } from './HeroCarousel'
import { Recommendations } from './Recommendations'

export function HomePage() {
  const { data: categories = [] } = useCategories()
  const [category, setCategory] = useState('')
  const recommendations = useRecommendations().data ?? []
  const spotlight = recommendations.find((product) => product.modelUrl)
  const feed = useRef<HTMLElement>(null)

  function select(id: string) {
    setCategory(id)
    feed.current?.scrollIntoView?.({ behavior: 'smooth' })
  }

  return (
    <>
      <HeroCarousel />
      <CategoryTabs categories={categories} selected={category} onSelect={select} />
      {spotlight && <section className="my-10 grid items-center gap-6 overflow-hidden rounded-2xl bg-[#141413] p-6 text-white md:grid-cols-2"><div><p className="text-xs uppercase tracking-[0.2em] text-white/60">3D Fitting Spotlight</p><h2 className="mt-3 text-2xl font-semibold">{spotlight.name}</h2><Link to={`/products/${spotlight.id}`} className="mt-6 inline-block rounded-full bg-white px-5 py-2 text-sm text-[#141413]">상세 보기</Link></div><div className="relative aspect-square rounded-xl bg-white/10"><ModelViewer src={spotlight.modelUrl!} alt={`${spotlight.name} 3D 모델`} /></div></section>}
      <Recommendations />
      <CatalogFeed ref={feed} category={category} title={categories.find((c) => c.id === category)?.name ?? '전체 상품'} />
    </>
  )
}
