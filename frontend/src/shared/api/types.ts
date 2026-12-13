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

export type Profile = { id: string; email: string; name: string; phone: string | null }

export type OrderStatus = 'PAID' | 'PREPARING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED'

export type OrderSummary = {
  id: string
  createdAt: string
  representativeProduct: string
  total: number
  refunded: number
  status: OrderStatus
}

export type OrderLine = {
  id: string
  productId: string
  name: string
  color: string
  size: string
  quantity: number
  unitPrice: number
  cancelled: number
  returned: number
  exchanged: number
  sourceRequestId: string | null
}

export type OrderDetail = {
  id: string
  createdAt: string
  status: OrderStatus
  lines: OrderLine[]
  total: number
  shippingFee: number
  refunded: number
  destination: { recipient: string; phone: string; postcode: string; address: string; detail: string; memo: string }
  shipment: { carrier: string | null; trackingNumber: string | null; shippedAt: string | null; deliveredAt: string | null } | null
}

export type CartItem = {
  optionId: string
  productId: string | null
  name: string
  color: string | null
  size: string | null
  image: string | null
  quantity: number
  available: number
  unitPrice: number
  amount: number
  selected: boolean
  status: 'AVAILABLE' | 'ADJUST_QUANTITY' | 'SOLD_OUT' | 'UNAVAILABLE'
  priceChanged: boolean
}

export type CartView = { items: CartItem[]; selectedItemsTotal: number; shippingFee: number; count: number }

export type ReviewFit = 'SMALL' | 'TRUE_TO_SIZE' | 'LARGE'
export type ReviewPhoto = { reviewId: string; url: string; authorName: string; optionColor: string; optionSize: string; rating: number; fit: ReviewFit; heightCm: number | null; weightKg: number | null; content: string }
export type ReviewItem = { id: string; productId: string; orderId: string; orderLineId: string; authorName: string; optionColor: string; optionSize: string; rating: number; fit: ReviewFit; heightCm: number | null; weightKg: number | null; content: string; images: string[]; helpfulCount: number; helpfulByMe: boolean; createdAt: string; updatedAt: string }
export type ReviewSummary = { averageRating: number; totalCount: number; photoCount: number; fitDistribution: { small: number; trueToSize: number; large: number }; recentPhotos: ReviewPhoto[] }
export type RestockAlert = { optionId: string; productId: string; name: string; color: string; size: string; available: number }

export type Destination = { recipient: string; phone: string; postcode: string; address: string; detail: string; memo: string }

export type PurchaseLine = {
  cartLineId: string
  productId: string
  optionId: string
  name: string
  color: string
  size: string
  quantity: number
  unitPrice: number
}

export type Checkout = {
  id: string
  buyerName: string
  buyerEmail: string
  buyerPhone: string | null
  destination: Destination | null
  lines: PurchaseLine[]
  itemsTotal: number
  shippingFee: number
  total: number
  quoteVersion: number
  expiresAt: string
  attemptId: string | null
  orderId: string | null
}

export type PaymentView = {
  checkoutId: string
  attemptId: string | null
  provider: string | null
  status: 'READY' | 'PENDING' | 'APPROVED' | 'FAILED' | 'CANCELLED' | 'EXPIRED'
  orderId: string | null
  amount: number
  currency: string
  retryable: boolean
  expiresAt: string
}
