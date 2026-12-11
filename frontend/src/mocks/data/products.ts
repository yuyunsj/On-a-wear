import type { Category, ProductOption } from '../../shared/api/types'
import type { MockProduct } from '../catalog'

export const categories: Category[] = [
  { id: 'top', name: '상의' },
  { id: 'bottom', name: '하의' },
  { id: 'outer', name: '아우터' },
  { id: 'shoes', name: '신발' },
]

const names: Record<string, string[]> = {
  top: ['베이직 티셔츠', '옥스퍼드 셔츠', '오버핏 맨투맨', '골지 니트', '스트라이프 긴팔', '린넨 셔츠', '후드 스웨트', '반팔 카라 니트'],
  bottom: ['와이드 데님 팬츠', '치노 팬츠', '조거 팬츠', '슬랙스', '카고 팬츠', '버뮤다 쇼츠', '코듀로이 팬츠', '트레이닝 팬츠'],
  outer: ['싱글 울 코트', '나일론 점퍼', '데님 재킷', '숏 패딩', '후드 집업', '트렌치 코트', '플리스 재킷'],
  shoes: ['캔버스 스니커즈', '레더 로퍼', '러닝화', '첼시 부츠', '스트랩 샌들', '더비 슈즈', '슬립온'],
}

const brands = ['모노', '데일리룸', '스튜디오 온', '베이스랩']
const prices: Record<string, number> = { top: 19000, bottom: 39000, outer: 89000, shoes: 59000 }

function makeOptions(id: string, categoryId: string, index: number): ProductOption[] {
  const sizes = categoryId === 'shoes' ? ['250', '260', '270'] : ['S', 'M', 'L']
  const colors = index % 2 === 0 ? ['black', 'white'] : ['navy', 'beige']
  return colors.flatMap((color, c) =>
    sizes.map((size, s) => ({ id: `${id}-${color}-${size}`, color, size, available: (index + c * 2 + s) % 6, active: true })),
  )
}

const measures = (categoryId: string, step: number): Record<string, number> =>
  categoryId === 'bottom'
    ? { 총장: 100 + step * 2, 허리단면: 36 + step * 2 }
    : categoryId === 'shoes'
      ? { 발길이: 25 + step }
      : { 총장: 66 + step * 2, 가슴단면: 52 + step * 3 }

let serial = 0

export const products: MockProduct[] = categories.flatMap(({ id: categoryId }) =>
  names[categoryId]!.map((name, i) => {
    serial += 1
    const id = `p${String(serial).padStart(2, '0')}`
    const image = `/images/${categoryId}.svg`
    const sizes = categoryId === 'shoes' ? ['250', '260', '270'] : ['S', 'M', 'L']
    return {
      id,
      code: id.toUpperCase(),
      name,
      brand: brands[serial % brands.length]!,
      price: prices[categoryId]! + (i % 4) * 5000,
      modelUrl: `/models/${categoryId}.glb`,
      categoryId,
      description: `${name}입니다. 매일 입기 좋은 기본 상품입니다.`,
      material: '면 100%',
      care: '30도 이하 찬물에서 단독 세탁해 주세요.',
      shippingInfo: '배송비 3,000원, 50,000원 이상 무료. 결제 후 2~3일 안에 출고합니다.',
      images: [{ url: image, wornSize: i === 0 ? sizes[1]! : null }],
      options: makeOptions(id, categoryId, serial),
      measurementMethod: '제품을 평평하게 놓고 잰 값(cm)입니다.',
      measurements: sizes.map((size, step) => ({ size, dimensions: measures(categoryId, step) })),
      published: true,
      createdAt: new Date(Date.UTC(2026, 0, serial)).toISOString(),
      updatedAt: new Date(Date.UTC(2026, 0, serial)).toISOString(),
      version: 0,
      salesCount: (serial * 37) % 101,
      keywords: categoryId === 'bottom' ? ['바지', '데일리'] : ['데일리'],
    }
  }),
)

const soldOut = (p: MockProduct) => p.options.forEach((o) => (o.available = 0))
soldOut(products[2]!)
soldOut(products[11]!)
products[5]!.published = false
Object.assign(products[17]!, { modelUrl: null, images: [] })
products[24]!.options = []

for (const i of [0, 4, 9, 14, 19, 23, 27, 29]) {
  const product = products[i]!
  product.originalPrice = product.price + (i % 3 === 0 ? 6000 : 15000)
}
