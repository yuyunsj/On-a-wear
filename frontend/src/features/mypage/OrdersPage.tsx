import { Link, useSearchParams } from 'react-router'
import { Retry } from '../../shared/ui/Retry'
import { won } from '../../shared/won'
import { PAGE_SIZE, useOrders } from './api'
import { date, orderStatus } from './status'

const pager = 'rounded-full border border-neutral-300 px-4 py-2 text-sm'

export function OrdersPage() {
  const [params, setParams] = useSearchParams()
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1)
  const orders = useOrders(page)

  if (orders.isPending) return <p className="py-16 text-center text-sm text-neutral-500">불러오는 중</p>
  if (orders.isError) return <Retry onRetry={orders.refetch} />
  const { items, total } = orders.data
  if (total === 0) {
    return (
      <div className="py-16 text-center">
        <p className="text-sm">아직 주문이 없어요</p>
        <Link to="/" className="mt-4 inline-block rounded-full bg-neutral-900 px-6 py-2.5 text-sm text-white">상품 보기</Link>
      </div>
    )
  }

  return (
    <>
      <ul aria-label="주문 내역" className="space-y-3">
        {items.map((order) => (
          <li key={order.id}>
            <Link to={`/mypage/orders/${order.id}`} className="block rounded-lg border border-neutral-200 p-4 hover:border-neutral-900">
              <p className="flex justify-between text-xs text-neutral-500">
                <span>{date(order.createdAt)} · {order.id}</span>
                <span className="font-semibold text-neutral-900">{orderStatus[order.status]}</span>
              </p>
              <p className="mt-2 text-sm">{order.representativeProduct}</p>
              <p className="mt-1 text-sm font-semibold">{won(order.total)}</p>
            </Link>
          </li>
        ))}
      </ul>
      {total > PAGE_SIZE && (
        <div className="mt-6 flex justify-center gap-3">
          {page > 1 && <button type="button" className={pager} onClick={() => setParams({ page: String(page - 1) })}>이전</button>}
          {page * PAGE_SIZE < total && <button type="button" className={pager} onClick={() => setParams({ page: String(page + 1) })}>다음</button>}
        </div>
      )}
    </>
  )
}
