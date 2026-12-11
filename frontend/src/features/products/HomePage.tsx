import { useRef, useState } from 'react'
import { useCategories } from './api'
import { CatalogFeed } from './CatalogFeed'
import { CategoryTabs } from './CategoryTabs'
import { HeroCarousel } from './HeroCarousel'
import { Recommendations } from './Recommendations'

export function HomePage() {
  const { data: categories = [] } = useCategories()
  const [category, setCategory] = useState('')
  const feed = useRef<HTMLElement>(null)

  function select(id: string) {
    setCategory(id)
    feed.current?.scrollIntoView?.({ behavior: 'smooth' })
  }

  return (
    <>
      <HeroCarousel />
      <CategoryTabs categories={categories} selected={category} onSelect={select} />
      <Recommendations />
      <CatalogFeed ref={feed} category={category} title={categories.find((c) => c.id === category)?.name ?? '전체 상품'} />
    </>
  )
}
