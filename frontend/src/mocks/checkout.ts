import { http, HttpResponse } from 'msw/http'
import type { Checkout, Destination, PaymentView, PurchaseLine } from '../shared/api/types'
import { addOrder, currentProfile } from './account'
import { find, removePurchased, selectedLines } from './shop'

type Stored = Checkout & { customerId: string; status: PaymentView['status'] }

const KEY = 'mockCheckout'
const load = (): { checkouts: Record<string, Stored> } => JSON.parse(localStorage.getItem(KEY) ?? '{"checkouts":{}}')
const store = (checkout: Stored) => {
  const state = load()
  state.checkouts[checkout.id] = checkout
  localStorage.setItem(KEY, JSON.stringify(state))
}

const fail = (status: number, code: string, message: string, details?: unknown) =>
  HttpResponse.json({ code, message, details }, { status })
const missing = () => fail(404, 'NOT_FOUND', '대상을 찾을 수 없습니다.')

function owned(id: unknown) {
  const checkout = load().checkouts[String(id)]
  return checkout && checkout.customerId === currentProfile()?.id ? checkout : undefined
}

function quote(checkout: Stored, wanted: { optionId: string; quantity: number }[]) {
  const priced: PurchaseLine[] = []
  for (const { optionId, quantity } of wanted) {
    const { product, option } = find(optionId)!
    const available = product.published ? option.available : 0
    if (quantity > available) {
      return fail(409, 'INSUFFICIENT_STOCK', '상품의 구매 가능 수량을 확인해 주세요.', { optionId, available })
    }
    const { color, size } = option
    priced.push({ cartLineId: optionId, productId: product.id, optionId, name: product.name, color, size, quantity, unitPrice: product.price })
  }
  checkout.lines = priced
  checkout.itemsTotal = priced.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0)
  checkout.total = checkout.itemsTotal + checkout.shippingFee
  checkout.quoteVersion++
}

const expired = (checkout: Stored) => Date.parse(checkout.expiresAt) <= Date.now()

function view(checkout: Stored): PaymentView {
  const { id, attemptId, orderId, total, expiresAt } = checkout
  const closed = checkout.status === 'FAILED' || checkout.status === 'CANCELLED'
  const status = expired(checkout) && (closed || checkout.status === 'READY') ? 'EXPIRED' : checkout.status
  return {
    checkoutId: id,
    attemptId,
    provider: attemptId ? 'demo' : null,
    status,
    orderId,
    amount: total,
    currency: 'KRW',
    retryable: closed && !expired(checkout),
    expiresAt,
  }
}

export const checkoutHandlers = [
  http.post('/api/checkouts', () => {
    const me = currentProfile()
    if (!me) return fail(401, 'AUTH_REQUIRED', '인증 정보를 확인해 주세요.')
    const wanted = selectedLines()
    if (!wanted.length) return fail(400, 'NO_SELECTED_ITEMS', '주문할 상품을 선택해 주세요.')
    const checkout: Stored = {
      id: crypto.randomUUID(),
      customerId: me.id,
      buyerName: me.name,
      buyerEmail: me.email,
      buyerPhone: me.phone,
      destination: null,
      lines: [],
      itemsTotal: 0,
      shippingFee: 3000,
      total: 0,
      quoteVersion: 0,
      expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
      attemptId: null,
      orderId: null,
      status: 'READY',
    }
    const short = quote(checkout, wanted)
    if (short) return short
    store(checkout)
    return HttpResponse.json(checkout, { status: 201 })
  }),
  http.get('/api/checkouts/:id', ({ params }) => {
    const checkout = owned(params.id)
    return checkout ? HttpResponse.json(checkout) : missing()
  }),
  http.patch('/api/checkouts/:id', async ({ params, request }) => {
    const body = (await request.json()) as { buyerName: string; buyerEmail: string; buyerPhone: string; destination: Destination }
    const checkout = owned(params.id)
    if (!checkout) return missing()
    Object.assign(checkout, body)
    const short = quote(checkout, checkout.lines)
    if (short) return short
    store(checkout)
    return HttpResponse.json(checkout)
  }),
  http.post('/api/checkouts/:id/payment-attempts', async ({ params, request }) => {
    const { quoteVersion } = (await request.json()) as { quoteVersion: number }
    const checkout = owned(params.id)
    if (!checkout) return missing()
    if (expired(checkout)) return fail(409, 'CHECKOUT_EXPIRED', '장바구니에서 주문서를 다시 작성해 주세요.')
    if (quoteVersion !== checkout.quoteVersion) {
      return fail(409, 'QUOTE_CHANGED', '최신 주문 금액을 확인한 뒤 결제를 다시 시작해 주세요.', checkout)
    }
    store(Object.assign(checkout, { attemptId: crypto.randomUUID(), status: 'PENDING' }))
    return HttpResponse.json(view(checkout))
  }),
  http.get('/api/checkouts/:id/payment-status', ({ params }) => {
    const checkout = owned(params.id)
    return checkout ? HttpResponse.json(view(checkout)) : missing()
  }),
  http.post('/api/demo/checkouts/:id/payment-attempts/:attemptId/outcome', async ({ params, request }) => {
    const { outcome } = (await request.json()) as { outcome: 'APPROVED' | 'FAILED' | 'CANCELLED' }
    const checkout = owned(params.id)
    if (!checkout || checkout.attemptId !== params.attemptId) return missing()
    if (checkout.status !== 'PENDING') return HttpResponse.json(view(checkout))
    checkout.status = outcome
    if (outcome === 'APPROVED') {
      checkout.orderId = `ORD-${Date.now()}`
      addOrder(checkout.customerId, {
        id: checkout.orderId,
        createdAt: new Date().toISOString(),
        status: 'PAID',
        lines: checkout.lines.map((l) => ({
          id: l.optionId,
          productId: l.productId,
          name: l.name,
          color: l.color,
          size: l.size,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          cancelled: 0,
          returned: 0,
          exchanged: 0,
          sourceRequestId: null,
        })),
        total: checkout.total,
        shippingFee: checkout.shippingFee,
        refunded: 0,
        destination: checkout.destination!,
        shipment: null,
      })
      removePurchased(checkout.lines)
    }
    store(checkout)
    return HttpResponse.json(view(checkout))
  }),
]
