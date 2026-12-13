import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../../shared/api/client'

const faqs = [
  ['배송', '결제 후 2~3일 안에 출고됩니다.'],
  ['취소/교환/반품', '마이페이지 주문 상세에서 신청할 수 있습니다.'],
  ['3D 피팅 안내', '360° 모델을 드래그해 원하는 각도에서 확인하세요.'],
] as const

export function SupportPage() {
  const info = useQuery({
    queryKey: ['support'],
    queryFn: () => api<{ email: string; hours: string }>('/api/support'),
  })
  const [open, setOpen] = useState('')

  return (
    <section className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold">고객지원</h1>
      <p className="mt-3 text-sm">
        {info.data?.hours} · {info.data?.email}
      </p>
      <div className="mt-8 divide-y border-y">
        {faqs.map(([question, answer]) => (
          <div key={question}>
            <button
              type="button"
              className="w-full py-4 text-left font-semibold"
              onClick={() => setOpen(open === question ? '' : question)}
            >
              {question}
            </button>
            {open === question && <p className="pb-4 text-sm text-neutral-600">{answer}</p>}
          </div>
        ))}
      </div>
    </section>
  )
}

export function PolicyPage({ type }: { type: 'terms' | 'privacy' }) {
  return (
    <article className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-semibold">{type === 'terms' ? '이용약관' : '개인정보 처리방침'}</h1>
      <h2 className="font-semibold">제1조 목적</h2>
      <p className="text-sm leading-7">On-a-wear 서비스 이용에 필요한 권리와 의무를 정합니다.</p>
      <h2 className="font-semibold">제2조 안내</h2>
      <p className="text-sm leading-7">서비스 이용과 개인정보 보호를 위해 필요한 내용을 투명하게 안내합니다.</p>
    </article>
  )
}
