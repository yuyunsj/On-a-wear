import { Link, useLocation, useNavigate } from 'react-router'
import type { CartItem } from '../../shared/api/types'
import { buttonClass } from '../../shared/ui/Field'
import { ProductImage } from '../../shared/ui/ProductImage'
import { CheckoutSteps } from '../../shared/ui/CheckoutSteps'
import { Retry } from '../../shared/ui/Retry'
import { won } from '../../shared/won'
import { useCreateCheckout } from '../checkout/api'
import { useCart, useRemoveItem, useSelectAll, useUpdateItem } from './api'

const step = 'grid size-8 place-items-center disabled:opacity-30'

function warning({ status, available, priceChanged }: CartItem) {
  if (status === 'UNAVAILABLE') return '판매가 끝난 상품이에요'
  if (status === 'SOLD_OUT') return '품절됐어요'
  if (status === 'ADJUST_QUANTITY') return `구매 가능 수량은 ${available}개예요`
  if (priceChanged) return '담은 뒤 가격이 바뀌었어요'
}

export function CartPage() {
  const notice: string | undefined = useLocation().state?.notice
  const cart = useCart()
  const update = useUpdateItem()
  const remove = useRemoveItem()
  const selectAll = useSelectAll()
  const navigate = useNavigate()
  const checkout = useCreateCheckout()

  if (cart.isPending) return <p className="py-24 text-center text-sm text-neutral-500">불러오는 중</p>
  if (cart.isError) return <Retry onRetry={cart.refetch} />

  const { items, selectedItemsTotal, shippingFee } = cart.data
  const selected = items.filter((i) => i.selected)
  const busy = update.isPending || remove.isPending || selectAll.isPending
  const edit = <T,>(mutate: (input: T) => void) => (input: T) => {
    checkout.reset()
    mutate(input)
  }
  const change = edit(update.mutate)
  const failed = update.error ?? remove.error ?? selectAll.error ?? checkout.error
  const amounts = [
    ['선택 상품 합계', won(selectedItemsTotal)],
    ['배송비', won(shippingFee)],
    ['결제 예정 금액', won(selectedItemsTotal + shippingFee)],
  ]

  return (
    <div className="mx-auto max-w-2xl">
      <CheckoutSteps current={0} />
      <h1 className="mb-6 text-xl font-semibold">장바구니</h1>
      {notice && <p role="status" className="mb-4 rounded-md bg-neutral-100 px-3 py-2 text-sm">{notice}</p>}
      {items.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-sm">장바구니가 비어 있어요</p>
          <Link to="/" className="mt-4 inline-block rounded-full bg-neutral-900 px-6 py-2.5 text-sm text-white">쇼핑 계속하기</Link>
        </div>
      ) : (
        <>
          <label className="flex items-center gap-2 border-b border-neutral-200 pb-3 text-sm">
            <input type="checkbox" className="size-4 accent-neutral-900" checked={selected.length === items.length} disabled={busy} onChange={(e) => edit(selectAll.mutate)(e.target.checked)} />
            전체 선택
          </label>
          <ul className="divide-y divide-neutral-200 border-b border-neutral-200">
            {items.map((i) => (
              <li key={i.optionId} className="flex gap-3 py-4">
                <input
                  type="checkbox"
                  aria-label={`${i.name} 선택`}
                  className="mt-1 size-4 shrink-0 accent-neutral-900"
                  checked={i.selected}
                  disabled={busy}
                  onChange={(e) => change({ optionId: i.optionId, selected: e.target.checked })}
                />
                <div className="w-20 shrink-0 overflow-hidden rounded-md">
                  <ProductImage src={i.image ?? ''} alt="" />
                </div>
                <div className="min-w-0 flex-1 text-sm">
                  {i.productId ? <Link to={`/products/${i.productId}`} className="font-medium">{i.name}</Link> : <span>{i.name}</span>}
                  <p className="text-xs text-neutral-500">{i.color} / {i.size}</p>
                  <p className="text-xs text-neutral-500">{won(i.unitPrice)}</p>
                  {warning(i) && <p className="mt-1 text-xs text-red-600">{warning(i)}</p>}
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center rounded-full border border-neutral-300">
                      <button type="button" aria-label="수량 줄이기" className={step} disabled={busy || i.quantity <= 1} onClick={() => change({ optionId: i.optionId, quantity: Math.max(1, Math.min(i.quantity - 1, i.available)) })}>−</button>
                      <span className="w-8 text-center">{i.quantity}</span>
                      <button type="button" aria-label="수량 늘리기" className={step} disabled={busy || i.quantity >= i.available} onClick={() => change({ optionId: i.optionId, quantity: i.quantity + 1 })}>+</button>
                    </div>
                    <p className="font-semibold">{won(i.amount)}</p>
                  </div>
                </div>
                <button type="button" className="self-start text-xs text-neutral-500 underline" disabled={busy} onClick={() => edit(remove.mutate)(i.optionId)}>삭제</button>
              </li>
            ))}
          </ul>
          {failed && <p role="alert" className="mt-3 text-sm text-red-600">{failed.message}</p>}
          <dl className="mt-6 grid grid-cols-[1fr_auto] gap-y-1 text-sm">
            {amounts.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-neutral-500">{label}</dt>
                <dd className="text-right font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <button
            type="button"
            className={`${buttonClass} mt-6`}
            disabled={busy || checkout.isPending || selected.length === 0 || selected.some((i) => i.status !== 'AVAILABLE')}
            onClick={() => checkout.mutate(undefined, { onSuccess: (created) => navigate(`/checkout/${created.id}`) })}
          >
            주문하기
          </button>
        </>
      )}
    </div>
  )
}
