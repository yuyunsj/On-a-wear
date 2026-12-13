import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../../shared/api/client'
import { Retry } from '../../shared/ui/Retry'
import { won } from '../../shared/won'
import { CheckoutSteps } from '../../shared/ui/CheckoutSteps'
import { useOrder } from '../mypage/api'
import { usePaymentStatus } from './api'
import { Message, primary } from './Message'

const shop = <Link to="/" className="underline">쇼핑 계속하기</Link>
const toCart = <Link to="/cart" className="underline">장바구니로</Link>

function Completed({ orderId, amount }: { orderId: string; amount: number }) {
  const client = useQueryClient()
  const order = useOrder(orderId)

  useEffect(() => {
    client.invalidateQueries({ queryKey: ['cart'] })
    client.invalidateQueries({ queryKey: ['my', 'orders'] })
  }, [client])

  return (
    <Message title="주문이 완료됐어요">
      <p className="text-2xl font-semibold">{won(amount)}</p>
      <p className="text-neutral-500">주문번호 {orderId}</p>
      <ul>
        {order.data?.lines.map((line) => (
          <li key={line.id}>{line.name} · {line.color} / {line.size} · {line.quantity}개</li>
        ))}
      </ul>
      <Link to={`/mypage/orders/${orderId}`} className={primary}>주문 상세 보기</Link>
      {shop}
    </Message>
  )
}

export function ResultPage() {
  const id = useParams().checkoutId!
  const payment = usePaymentStatus(id)

  if (payment.isPending) return <p className="py-24 text-center text-sm text-neutral-500">불러오는 중</p>
  if (payment.isError && !payment.data) {
    const missing = payment.error instanceof ApiError && payment.error.status === 404
    return missing ? <Message title="주문서를 찾을 수 없어요">{toCart}</Message> : <Retry onRetry={payment.refetch} />
  }
  const { status, orderId, amount, retryable, provider } = payment.data

  if (status === 'APPROVED' && orderId) return <><CheckoutSteps current={3} /><Completed orderId={orderId} amount={amount} /></>
  if (status === 'EXPIRED') {
    return (
      <Message title="주문 시간이 지났어요">
        <p>장바구니에서 상품과 금액을 다시 확인해 주세요.</p>
        <Link to="/cart" className={primary}>장바구니로</Link>
      </Message>
    )
  }
  if (status === 'FAILED' || status === 'CANCELLED') {
    return (
      <Message title={status === 'FAILED' ? '결제에 실패했어요' : '결제를 취소했어요'}>
        {retryable && <Link to={`/checkout/${id}`} className={primary}>다시 결제하기</Link>}
        {toCart}
      </Message>
    )
  }
  if (status === 'READY') {
    return (
      <Message title="아직 결제하지 않았어요">
        <Link to={`/checkout/${id}`} className={primary}>주문서로</Link>
      </Message>
    )
  }
  return (
    <Message title="결제를 확인하고 있어요">
      <p className="text-neutral-500">잠시만 기다려 주세요. 다시 결제하지 않아도 돼요.</p>
      {provider === 'demo' && <Link to={`/checkout/${id}/pay`} className="underline">테스트 결제 화면으로</Link>}
    </Message>
  )
}
