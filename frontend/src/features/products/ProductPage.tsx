import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../../shared/api/client'
import type { ProductDetail } from '../../shared/api/types'
import { buttonClass } from '../../shared/ui/Field'
import { ModelViewer } from '../../shared/ui/ModelViewer'
import { Price } from '../../shared/ui/Price'
import { ProductImage } from '../../shared/ui/ProductImage'
import { Retry } from '../../shared/ui/Retry'
import { WishButton } from '../../shared/ui/WishButton'
import { won } from '../../shared/won'
import { useMemberOnly } from '../auth/useMemberOnly'
import { useAddToCart } from '../cart/api'
import { unsupported, useRestockAlerts, useToggleRestock } from '../restock/api'
import { useProduct } from './api'
import { Recommendations } from './Recommendations'
import { ProductReviews } from '../reviews/ProductReviews'
import { ProductDetailSkeleton } from '../../shared/ui/Skeleton'
import { useToast } from '../../shared/ui/Toast'

const choice =
  'min-w-14 rounded-md border border-neutral-300 px-3 py-2 text-sm hover:border-neutral-900 aria-pressed:border-neutral-900 aria-pressed:bg-neutral-900 aria-pressed:text-white'
const step = 'grid size-9 place-items-center disabled:opacity-30'

export function ProductPage() {
  const id = useParams().productId!
  return <ProductLoader key={id} id={id} />
}

function ProductLoader({ id }: { id: string }) {
  const product = useProduct(id)

  if (product.isPending) return <ProductDetailSkeleton />
  if (product.isError) {
    const gone = product.error instanceof ApiError && product.error.status >= 400 && product.error.status < 500
    if (!gone) return <Retry onRetry={product.refetch} />
    return (
      <div className="py-24 text-center">
        <p className="text-sm">이용할 수 없는 상품입니다</p>
        <Link to="/" className="mt-4 inline-block text-sm underline">상품 목록으로</Link>
      </div>
    )
  }
  return <ProductView detail={product.data} />
}

function Gallery({ detail: { product } }: { detail: ProductDetail }) {
  const [view, setView] = useState(product.modelUrl ? -1 : 0)
  const tabs = [...(product.modelUrl ? [-1] : []), ...product.images.map((_, i) => i)]

  return (
    <div>
      <div className="relative overflow-hidden rounded-lg">
        <ProductImage src={product.images[Math.max(0, view)]?.url ?? ''} alt={product.name} />
        {view === -1 && product.modelUrl && <ModelViewer src={product.modelUrl} alt={`${product.name} 3D 모델`} zoom />}
      </div>
      {tabs.length > 1 && (
        <div className="mt-3 flex gap-2">
          {tabs.map((tab) => (
            <button key={tab} type="button" aria-label={tab === -1 ? '3D' : `사진 ${tab + 1}`} aria-pressed={view === tab} onClick={() => setView(tab)} className={`${choice} overflow-hidden p-0`}>
              {tab === -1 ? <span className="grid size-14 place-items-center">3D</span> : <ProductImage src={product.images[tab]?.url ?? ''} alt="" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function ProductView({ detail }: { detail: ProductDetail }) {
  const { product, options } = detail
  const member = useMemberOnly()
  const add = useAddToCart()
  const alerts = useRestockAlerts(!!member.me)
  const restock = useToggleRestock()
  const { show } = useToast()
  const [color, setColor] = useState('')
  const [size, setSize] = useState('')
  const [quantity, setQuantity] = useState(1)

  const colors = [...new Set(options.map((o) => o.color))]
  const sizes = [...new Set(options.map((o) => o.size))]
  const option = options.find((o) => o.color === color && o.size === size)
  const soldOut = !!option && option.available <= 0
  const limit = Math.min(99, option?.available ?? 1)
  const subscribed = !!alerts.data?.some((a) => a.optionId === option?.id)
  const worn = product.images.find((image) => image.wornSize)?.wornSize
  const measures = Object.keys(product.measurements[0]?.dimensions ?? {})

  const pick = (select: (value: string) => void, value: string) => {
    select(value)
    setQuantity(1)
    add.reset()
    restock.reset()
  }

  const available = add.error instanceof ApiError ? (add.error.details as { available?: number } | undefined)?.available : undefined
  const addError = add.error && (available === undefined ? add.error.message : `구매 가능 수량은 ${available}개예요`)

  const notify = () => member.run(() => restock.mutate({ optionId: option!.id, on: !subscribed }, { onSuccess: () => show(subscribed ? '재입고 알림을 해제했어요' : '재입고 알림을 신청했어요') }))

  return (
    <>
      <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
        <div className="lg:sticky lg:top-24"><Gallery detail={detail} /></div>
        <div>
          <p className="text-xs text-neutral-500">{product.brand}</p>
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-2xl font-semibold">{product.name}</h1>
            <WishButton id={product.id} name={product.name} className="shrink-0 border border-neutral-200" />
          </div>
          <p className="mt-2 text-lg font-semibold">
            <Price price={product.price} originalPrice={product.originalPrice} />
          </p>

          {options.length === 0 ? (
            <p className="mt-8 rounded-md bg-neutral-100 px-4 py-3 text-sm">지금은 구매할 수 없어요</p>
          ) : (
            <>
              <h2 className="mt-8 mb-2 text-sm font-semibold">색상</h2>
              <div className="flex flex-wrap gap-2">
                {colors.map((c) => (
                  <button key={c} type="button" aria-pressed={c === color} className={choice} onClick={() => pick(setColor, c)}>{c}</button>
                ))}
              </div>
              <h2 className="mt-5 mb-2 text-sm font-semibold">사이즈</h2>
              <div className="flex flex-wrap gap-2">
                {sizes.map((s) => {
                  const match = options.find((o) => o.color === color && o.size === s)
                  const empty = !!color && (!match || match.available <= 0)
                  return (
                    <button key={s} type="button" aria-pressed={s === size} disabled={!!color && !match} className={`${choice} ${empty ? 'text-neutral-400' : ''}`} onClick={() => pick(setSize, s)}>
                      {empty ? `${s} 품절` : s}
                    </button>
                  )
                })}
              </div>

              {soldOut ? (
                <div className="mt-6">
                  <button type="button" className={buttonClass} disabled={restock.isPending} onClick={notify}>
                    {subscribed ? '재입고 알림 해제' : '재입고 알림 받기'}
                  </button>
                  {restock.error && (
                    <p role="alert" className="mt-2 text-sm text-red-600">
                      {unsupported(restock.error) ? '아직 알림을 신청할 수 없어요' : restock.error.message}
                    </p>
                  )}
                  {subscribed && <p role="status" className="mt-2 text-sm">다시 들어오면 메일로 알려드릴게요</p>}
                </div>
              ) : (
                <>
                  <div className="mt-6 flex items-center justify-between">
                    <div className="flex items-center rounded-full border border-neutral-300 text-sm">
                      <button type="button" aria-label="수량 줄이기" className={step} disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)}>−</button>
                      <span className="w-8 text-center">{quantity}</span>
                      <button type="button" aria-label="수량 늘리기" className={step} disabled={!option || quantity >= limit} onClick={() => setQuantity(quantity + 1)}>+</button>
                    </div>
                    <p className="text-sm">예상 금액 <strong className="ml-1 text-lg">{won(product.price * quantity)}</strong></p>
                  </div>
                  <button type="button" className={`${buttonClass} mt-4`} disabled={!option || add.isPending} onClick={() => member.run(() => add.mutate({ optionId: option!.id, quantity }, { onSuccess: () => show('장바구니에 담았어요') }))}>
                    장바구니 담기
                  </button>
                  {add.isSuccess && (
                    <p role="status" className="mt-3 flex justify-between rounded-md bg-neutral-100 px-4 py-3 text-sm">
                      장바구니에 담았어요
                      <Link to="/cart" className="font-semibold underline">장바구니 보기</Link>
                    </p>
                  )}
                  {addError && <p role="alert" className="mt-3 text-sm text-red-600">{addError}</p>}
                </>
              )}
            </>
          )}

          <details className="mt-8 border-y border-neutral-200 py-3 text-sm">
            <summary className="cursor-pointer font-semibold">사이즈표</summary>
            <table className="mt-3 w-full text-center text-xs">
              <thead>
                <tr className="border-b border-neutral-200">
                  <th className="py-2">사이즈</th>
                  {measures.map((m) => <th key={m}>{m}</th>)}
                </tr>
              </thead>
              <tbody>
                {product.measurements.map((row) => (
                  <tr key={row.size}>
                    <td className="py-1.5">{row.size}</td>
                    {measures.map((m) => <td key={m}>{row.dimensions[m]}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-neutral-500">{product.measurementMethod}</p>
            {worn && <p className="text-xs text-neutral-500">모델 착용 사이즈 {worn}</p>}
          </details>
          <dl className="mt-4 space-y-3 text-sm">
            {[
              ['상품 설명', product.description],
              ['소재', product.material],
              ['세탁', product.care],
              ['배송·교환', product.shippingInfo],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="font-semibold">{label}</dt>
                <dd className="text-neutral-600">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <Recommendations productId={product.id} />
      <ProductReviews productId={product.id} />
      {member.prompt}
    </>
  )
}
