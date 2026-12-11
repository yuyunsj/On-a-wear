import { Link } from 'react-router'
import { Reveal } from '../../shared/ui/Reveal'
import { useCategories } from './api'
import { HeroCarousel } from './HeroCarousel'
import { getLastViewedCategory } from './lastViewed'
import { Recommendations } from './Recommendations'

export function HomePage() {
  const { data: categories } = useCategories()
  return (
    <>
      <HeroCarousel />
      <Reveal>
        <nav aria-label="카테고리 바로가기" className="mt-6 grid grid-cols-4 gap-2 md:gap-4">
          {categories?.map((category) => (
            <Link
              key={category.id}
              to={`/products?category=${category.id}`}
              className="rounded-md border border-neutral-200 py-4 text-center text-sm transition-colors hover:border-neutral-900 hover:bg-neutral-900 hover:text-white"
            >
              {category.name}
            </Link>
          ))}
        </nav>
      </Reveal>
      <Recommendations categoryId={getLastViewedCategory() ?? undefined} />
    </>
  )
}
