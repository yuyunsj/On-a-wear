import { Link } from 'react-router'
const steps = ['장바구니', '주문서', '결제', '완료']
export function CheckoutSteps({ current }: { current: number }) { return <nav aria-label="주문 진행" className="mb-8 flex items-center justify-center gap-2 text-xs text-[#73706A] sm:gap-4">{steps.map((step, i) => <span key={step} className="flex items-center gap-2"><Link to={i === 0 ? '/cart' : '#'} aria-current={i === current ? 'step' : undefined} className={i === current ? 'font-semibold text-[#141413]' : ''}>{i + 1}. {step}</Link>{i < steps.length - 1 && <span aria-hidden="true">→</span>}</span>)}</nav> }
