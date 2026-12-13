import { Link, useParams } from 'react-router'
import { ApiError } from '../../shared/api/client'
import { Retry } from '../../shared/ui/Retry'
import { won } from '../../shared/won'
import { useOrder } from './api'
import { useRequests } from '../requests/api'
import { date, orderStatus } from './status'

const back = <Link to="/mypage" className="mt-6 inline-block text-sm underline">주문 내역으로</Link>

export function OrderPage() {
  const order = useOrder(useParams().orderId!)
  const requests = useRequests(useParams().orderId!)

  if (order.isPending) return <p className="py-16 text-center text-sm text-neutral-500">불러오는 중</p>
  if (order.isError) {
    const missing = order.error instanceof ApiError && order.error.status >= 400 && order.error.status < 500
    return (
      <div className="text-center">
        {missing ? <p className="pt-16 text-sm">주문을 찾을 수 없어요</p> : <Retry onRetry={order.refetch} />}
        {back}
      </div>
    )
  }
  const { id, createdAt, status, lines, total, shippingFee, refunded, destination, shipment } = order.data
  const amounts = [
    ['상품 금액', won(total - shippingFee)],
    ['배송비', won(shippingFee)],
    ['총 결제 금액', won(total)],
    ...(refunded > 0 ? [['누적 환불액', won(refunded)]] : []),
  ]

  return (
    <section>
      <h2 className="text-lg font-semibold">주문 상세</h2>
      <Link to={`/mypage/orders/${id}/requests/new`} className="mt-3 inline-block text-sm underline">취소·교환·반품 신청</Link>
      {requests.data && <ul className="mt-3 text-sm">{requests.data.map((req) => <li key={String(req)}><Link to={`/mypage/orders/${id}/requests/${String(req)}`} className="underline">신청 내역</Link></li>)}</ul>}
      <p className="mt-1 text-xs text-neutral-500">{date(createdAt)} · {id} · {orderStatus[status]}</p>
      <ul className="mt-4 divide-y divide-neutral-200 border-y border-neutral-200">
        {lines.map((line) => (
          <li key={line.id} className="flex justify-between gap-4 py-3 text-sm">
            <div>
              <Link to={`/products/${line.productId}`} className="font-medium">{line.name}</Link>
              {line.sourceRequestId && <span className="ml-2 rounded bg-neutral-100 px-1.5 text-xs">교환품</span>}
              <p className="text-xs text-neutral-500">
                {line.color} / {line.size} · {line.quantity}개
                {line.cancelled > 0 && ` · 취소 ${line.cancelled}개`}
                {line.returned > 0 && ` · 반품 ${line.returned}개`}
              </p>
              {status === 'DELIVERED' && <Link to="/mypage/reviews" className="mt-2 inline-block text-xs font-semibold underline">리뷰 작성</Link>}
            </div>
            <p className="font-semibold whitespace-nowrap">{won(line.unitPrice * line.quantity)}</p>
          </li>
        ))}
      </ul>
      <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-1 text-sm">
        {amounts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-neutral-500">{label}</dt>
            <dd className="text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-8 font-semibold">배송</h3>
      <div className="mt-2 space-y-1 text-sm">
        <p>{destination.recipient} · {destination.phone}</p>
        <p className="text-xs text-neutral-500">{destination.postcode}</p>
        <p>{destination.address} {destination.detail}</p>
        {destination.memo && <p className="text-neutral-500">{destination.memo}</p>}
        <p className="pt-2">{shipment?.trackingNumber ? `${shipment.carrier} ${shipment.trackingNumber}` : '아직 운송장이 없어요'}</p>
      </div>
      {back}
    </section>
  )
}
