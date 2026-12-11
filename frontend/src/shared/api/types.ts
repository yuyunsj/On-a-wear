export type Category = { id: string; name: string }

export type ProductSummary = {
  id: string
  name: string
  brand: string
  price: number
  thumbnailUrl: string | null
  modelUrl: string | null
  soldOut: boolean
}

export type ProductOption = { id: string; color: string; size: string; availableQty: number }

export type ProductDetail = ProductSummary & {
  categoryId: string
  description: string
  material: string
  care: string
  shippingInfo: string
  exchangeInfo: string
  images: string[]
  options: ProductOption[]
  sizeChart: { measureGuide: string; rows: { size: string; values: Record<string, number> }[] }
  wearingShots: { imageUrl: string; size: string }[]
}

export type Page<T> = {
  items: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}
