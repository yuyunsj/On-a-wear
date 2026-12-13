import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../shared/api/client'
import type { Checkout, PaymentView } from '../../shared/api/types'
import { buttonClass, Field } from '../../shared/ui/Field'
import { Retry } from '../../shared/ui/Retry'
import { won } from '../../shared/won'
import { CheckoutSteps } from '../../shared/ui/CheckoutSteps'
import { saveShipping, startPayment, useCheckout, usePaymentStatus } from './api'
import { Message, primary } from './Message'
import { type CheckoutForm, checkoutSchema } from './schema'

const loading = <p className="py-24 text-center text-sm text-neutral-500">불러오는 중</p>
const toCart = <Link to="/cart" className={primary}>장바구니로</Link>

const next = (id: string, { status, provider }: PaymentView) =>
  `/checkout/${id}/${status === 'PENDING' && provider === 'demo' ? 'pay' : 'result'}`

export function CheckoutPage() {
  const id = useParams().checkoutId!
  const checkout = useCheckout(id)
  const payment = usePaymentStatus(id)

  if (checkout.isPending || payment.isPending) return loading
  if (checkout.isError || payment.isError) {
    const error = checkout.error ?? payment.error
    if (error instanceof ApiError && error.status === 404) return <Message title="주문서를 찾을 수 없어요">{toCart}</Message>
    return <Retry onRetry={() => void Promise.all([checkout.refetch(), payment.refetch()])} />
  }
  const { status } = payment.data
  if (status === 'PENDING' || status === 'APPROVED') return <Navigate to={next(id, payment.data)} replace />
  if (status === 'EXPIRED') return <Message title="주문 시간이 지났어요">{toCart}</Message>
  return <OrderForm key={id} checkout={checkout.data} />
}

function OrderForm({ checkout }: { checkout: Checkout }) {
  const { id, lines, itemsTotal, shippingFee, total, destination } = checkout
  const client = useQueryClient()
  const navigate = useNavigate()
  const [problem, setProblem] = useState<{ message: string; fix?: boolean }>()
  const { register, handleSubmit, formState } = useForm<CheckoutForm>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      buyerName: checkout.buyerName,
      buyerEmail: checkout.buyerEmail,
      buyerPhone: checkout.buyerPhone ?? '',
      recipient: destination?.recipient ?? checkout.buyerName,
      phone: destination?.phone ?? '',
      postcode: destination?.postcode ?? '',
      address: destination?.address ?? '',
      detail: destination?.detail ?? '',
      memo: destination?.memo ?? '',
    },
  })
  const { errors, isSubmitting } = formState

  const show = (latest: Checkout) => client.setQueryData(['my', 'checkout', id], latest)
  const changed = () => setProblem({ message: '금액이 바뀌었어요. 확인한 뒤 다시 결제해 주세요.' })

  async function pay({ buyerName, buyerEmail, buyerPhone, ...to }: CheckoutForm) {
    setProblem(undefined)
    try {
      const saved = await saveShipping(id, { buyerName, buyerEmail, buyerPhone, destination: to })
      show(saved)
      if (saved.total !== total) return changed()
      const payment = await startPayment(id, saved.quoteVersion)
      client.setQueryData(['my', 'payment', id], payment)
      navigate(next(id, payment))
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (error.code === 'QUOTE_CHANGED') {
        show(error.details as Checkout)
        return changed()
      }
      if (error.status === 401) return client.setQueryData(['me'], null)
      if (error.code === 'INSUFFICIENT_STOCK') {
        const details = error.details as { optionId?: string; available?: number } | number | undefined
        if (typeof details !== 'object') return setProblem({ message: error.message, fix: true })
        const name = lines.find((l) => l.optionId === details.optionId)?.name ?? '상품'
        return setProblem({ message: `${name} 구매 가능 수량은 ${details.available}개예요`, fix: true })
      }
      setProblem({ message: error.message, fix: error.code.startsWith('CHECKOUT_') })
    }
  }

  const input = (name: keyof CheckoutForm, label: string, props: { type?: string; inputMode?: 'numeric' | 'tel'; autoComplete?: string } = {}) => (
    <Field label={label} error={errors[name]?.message} {...props} {...register(name)} />
  )
  const amounts = [
    ['상품 금액', won(itemsTotal)],
    ['배송비', won(shippingFee)],
    ['최종 결제 금액', won(total)],
  ]

  return (
    <>
      <CheckoutSteps current={1} />
    <form noValidate onSubmit={handleSubmit(pay)} className="mx-auto max-w-lg space-y-8">
      <h1 className="text-xl font-semibold">주문·결제</h1>
      <section>
        <h2 className="mb-2 font-semibold">주문 상품</h2>
        <ul className="divide-y divide-neutral-200 border-y border-neutral-200 text-sm">
          {lines.map((line) => (
            <li key={line.optionId} className="flex justify-between gap-4 py-3">
              <div>
                <p className="font-medium">{line.name}</p>
                <p className="text-xs text-neutral-500">{line.color} / {line.size} · {line.quantity}개</p>
              </div>
              <p className="font-semibold whitespace-nowrap">{won(line.unitPrice * line.quantity)}</p>
            </li>
          ))}
        </ul>
      </section>
      <fieldset className="space-y-3">
        <legend className="mb-2 font-semibold">주문자</legend>
        {input('buyerName', '주문자 이름', { autoComplete: 'name' })}
        {input('buyerEmail', '주문자 이메일', { type: 'email', autoComplete: 'email' })}
        {input('buyerPhone', '주문자 연락처', { inputMode: 'tel', autoComplete: 'tel' })}
      </fieldset>
      <fieldset className="space-y-3">
        <legend className="mb-2 font-semibold">배송지</legend>
        {input('recipient', '받는 사람')}
        {input('phone', '받는 사람 연락처', { inputMode: 'tel' })}
        {input('postcode', '우편번호', { inputMode: 'numeric', autoComplete: 'postal-code' })}
        {input('address', '주소', { autoComplete: 'street-address' })}
        {input('detail', '상세주소')}
        {input('memo', '배송 메모')}
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold">결제수단</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" checked readOnly className="size-4 accent-neutral-900" />
          테스트 결제 (실제 돈이 빠지지 않아요)
        </label>
      </fieldset>
      <dl className="grid grid-cols-[1fr_auto] gap-y-1 border-t border-neutral-200 pt-4 text-sm">
        {amounts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-neutral-500">{label}</dt>
            <dd className="text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div>
        {problem && (
          <p role="alert" className="mb-3 text-sm text-red-600">
            {problem.message}
            {problem.fix && <Link to="/cart" className="ml-2 underline">장바구니 수정</Link>}
          </p>
        )}
        <button type="submit" className={buttonClass} disabled={isSubmitting}>{won(total)} 결제하기</button>
      </div>
    </form>
    </>
  )
}
