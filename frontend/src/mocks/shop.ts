import { http, HttpResponse } from 'msw/http'
import type { CartItem, CartView, RestockAlert } from '../shared/api/types'
import { currentUserId } from './account'
import { products } from './data/products'

type Line = { optionId: string; quantity: number; selected: boolean; addedPrice: number }

const read = <T>(key: string): Record<string, T[]> => JSON.parse(localStorage.getItem(key) ?? '{}')
const write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value))

const CART = 'mockCart'
const RESTOCK = 'mockRestock'
const SHIPPING_FEE = 3000

const owner = () => currentUserId() ?? 'guest'
const lines = () => read<Line>(CART)[owner()] ?? []
const saveLines = (next: Line[]) => write(CART, { ...read(CART), [owner()]: next })

export function find(optionId: string) {
  for (const product of products) {
    const option = product.options.find((o) => o.id === optionId)
    if (option) return { product, option }
  }
}

export const selectedLines = () => lines().filter((l) => l.selected)

export function removePurchased(purchased: { optionId: string; quantity: number }[]) {
  saveLines(
    lines().flatMap((line) => {
      const bought = purchased.find((p) => p.optionId === line.optionId)?.quantity ?? 0
      return line.quantity > bought ? [{ ...line, quantity: line.quantity - bought }] : []
    }),
  )
}

function view(): CartView {
  const items: CartItem[] = lines().map((line) => {
    const { product, option } = find(line.optionId)!
    const available = product.published ? option.available : 0
    return {
      optionId: option.id,
      productId: product.id,
      name: product.name,
      color: option.color,
      size: option.size,
      image: product.images[0]?.url ?? null,
      quantity: line.quantity,
      available,
      unitPrice: product.price,
      amount: line.quantity * product.price,
      selected: line.selected,
      status: !product.published ? 'UNAVAILABLE' : available === 0 ? 'SOLD_OUT' : line.quantity > available ? 'ADJUST_QUANTITY' : 'AVAILABLE',
      priceChanged: product.price !== line.addedPrice,
    }
  })
  const total = items.filter((i) => i.selected).reduce((sum, i) => sum + i.amount, 0)
  return {
    items,
    selectedItemsTotal: total,
    shippingFee: total === 0 ? 0 : SHIPPING_FEE,
    count: items.reduce((sum, i) => sum + i.quantity, 0),
  }
}

export function mergeGuestCart(userId: string) {
  const carts = read<Line>(CART)
  const guest = carts.guest ?? []
  if (!guest.length) return false
  const mine = carts[userId] ?? []
  for (const addition of guest) {
    const existing = mine.find((l) => l.optionId === addition.optionId)
    if (existing) existing.quantity += addition.quantity
    else mine.push(addition)
  }
  write(CART, { ...carts, [userId]: mine, guest: [] })
  return true
}

const fail = (status: number, code: string, message: string, details?: unknown) =>
  HttpResponse.json({ code, message, details }, { status })
const missing = () => fail(404, 'NOT_FOUND', '대상을 찾을 수 없습니다.')
const unauthorized = () => fail(401, 'AUTH_REQUIRED', '인증 정보를 확인해 주세요.')
const short = (optionId: string, available: number) =>
  fail(409, 'INSUFFICIENT_STOCK', '상품의 구매 가능 수량을 확인해 주세요.', { optionId, available })

const alerts = () => read<string>(RESTOCK)[owner()] ?? []
const saveAlerts = (next: string[]) => write(RESTOCK, { ...read(RESTOCK), [owner()]: next })

export const shopHandlers = [
  http.get('/api/cart', () => HttpResponse.json(view())),
  http.post('/api/cart/items', async ({ request }) => {
    const { optionId, quantity } = (await request.json()) as { optionId: string; quantity: number }
    const found = find(optionId)
    if (!found?.product.published) return missing()
    const next = lines()
    const line = next.find((l) => l.optionId === optionId)
    const total = (line?.quantity ?? 0) + quantity
    if (total > found.option.available) return short(optionId, found.option.available)
    if (line) line.quantity = total
    else next.push({ optionId, quantity, selected: true, addedPrice: found.product.price })
    saveLines(next)
    return HttpResponse.json(view())
  }),
  http.patch('/api/cart/items/:optionId', async ({ params, request }) => {
    const body = (await request.json()) as { quantity?: number; selected?: boolean }
    const next = lines()
    const line = next.find((l) => l.optionId === params.optionId)
    if (!line) return missing()
    if (body.quantity !== undefined) {
      const { option } = find(line.optionId)!
      if (body.quantity > option.available) return short(line.optionId, option.available)
      line.quantity = body.quantity
    }
    if (body.selected !== undefined) line.selected = body.selected
    saveLines(next)
    return HttpResponse.json(view())
  }),
  http.delete('/api/cart/items/:optionId', ({ params }) => {
    saveLines(lines().filter((l) => l.optionId !== params.optionId))
    return HttpResponse.json(view())
  }),
  http.patch('/api/cart/selection', async ({ request }) => {
    const { selected } = (await request.json()) as { selected: boolean }
    saveLines(lines().map((l) => ({ ...l, selected })))
    return HttpResponse.json(view())
  }),
  http.get('/api/me/restock-alerts', () => {
    if (!currentUserId()) return unauthorized()
    return HttpResponse.json(
      alerts().map((optionId): RestockAlert => {
        const { product, option } = find(optionId)!
        const { color, size, available } = option
        return { optionId, productId: product.id, name: product.name, color, size, available }
      }),
    )
  }),
  http.post('/api/me/restock-alerts', async ({ request }) => {
    if (!currentUserId()) return unauthorized()
    const { optionId } = (await request.json()) as { optionId: string }
    if (!find(optionId)) return missing()
    saveAlerts([...new Set([...alerts(), optionId])])
    return new HttpResponse(null, { status: 204 })
  }),
  http.delete('/api/me/restock-alerts/:optionId', ({ params }) => {
    if (!currentUserId()) return unauthorized()
    saveAlerts(alerts().filter((id) => id !== params.optionId))
    return new HttpResponse(null, { status: 204 })
  }),
]
