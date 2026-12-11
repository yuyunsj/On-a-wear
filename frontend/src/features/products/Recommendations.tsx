import { ProductCard } from '../../shared/ui/ProductCard'
import { Reveal } from '../../shared/ui/Reveal'
import { useRecommendations } from './api'

export function Recommendations(props: { productId?: string; categoryId?: string }) {
  const { data } = useRecommendations(props)
  if (!data?.items.length) return null
  return (
    <section className="mt-12">
      <h2 className="mb-4 text-lg font-semibold">추천 상품</h2>
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
        {data.items.map((product, i) => (
          <Reveal key={product.id} delay={i * 100}>
            <ProductCard product={product} />
          </Reveal>
        ))}
      </div>
    </section>
  )
}
