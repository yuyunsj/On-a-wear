export type Category = { id: string; name: string }

export type ProductSummary = {
  id: string
  name: string
  price: number
  originalPrice?: number | null
  image: string
  soldOut: boolean
  modelUrl?: string | null
}

export type ProductOption = {
  id: string
  color: string
  size: string
  available: number
  active: boolean
}

export type Product = {
  id: string
  code: string
  name: string
  categoryId: string
  brand: string
  keywords: string[]
  price: number
  originalPrice?: number | null
  images: { url: string; wornSize: string | null }[]
  description: string
  material: string
  care: string
  shippingInfo: string
  measurementMethod: string
  measurements: { size: string; dimensions: Record<string, number> }[]
  published: boolean
  createdAt: string
  updatedAt: string
  version: number
  modelUrl?: string | null
}

export type ProductDetail = { product: Product; options: ProductOption[] }

export type ProductPage = {
  items: ProductSummary[]
  page: number
  size: number
  total: number
  searchPrompt: boolean
}
