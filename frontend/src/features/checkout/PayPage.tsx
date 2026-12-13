import { Navigate, useNavigate, useParams } from 'react-router'
import { Retry } from '../../shared/ui/Retry'
import { won } from '../../shared/won'
import { CheckoutSteps } from '../../shared/ui/CheckoutSteps'
import { useDemoOutcome, usePaymentStatus } from './api'
import { Message, primary } from './Message'

const secondary = 'rounded-full border border-neutral-300 px-8 py-3 text-sm hover:border-neutral-900 disabled:opacity-50'

export function PayPage() {
  const id = useParams().checkoutId!
  const navigate = useNavigate()
  const payment = usePaymentStatus(id)
  const outcome = useDemoOutcome(id)

  if (payment.isPending) return <p className="py-24 text-center text-sm text-neutral-500">불러오는 중</p>
  if (payment.isError) return <Retry onRetry={payment.refetch} />
  const { status, provider, attemptId, amount } = payment.data
  const result = `/checkout/${id}/result`
  if (status !== 'PENDING' || provider !== 'demo') return <Navigate to={result} replace />

  const finish = (value: string) =>
    outcome.mutate({ attemptId: attemptId!, outcome: value }, { onSuccess: () => navigate(result, { replace: true }) })

  return (
    <>
      <CheckoutSteps current={2} />
      <Message title="테스트 결제">
      <p className="text-2xl font-semibold">{won(amount)}</p>
      <p className="text-neutral-500">결제대행사 화면을 대신해요. 실제 돈은 빠지지 않아요.</p>
      <button type="button" className={primary} disabled={outcome.isPending} onClick={() => finish('APPROVED')}>결제 승인</button>
      <button type="button" className={secondary} disabled={outcome.isPending} onClick={() => finish('FAILED')}>결제 실패</button>
      <button type="button" className={secondary} disabled={outcome.isPending} onClick={() => finish('CANCELLED')}>결제 취소</button>
      {outcome.error && <p role="alert" className="text-red-600">{outcome.error.message}</p>}
    </Message>
    </>
  )
}
