import { Link } from 'react-router'

export function ComingSoon() {
  return (
    <section className="py-24 text-center">
      <h1 className="text-xl font-semibold">준비 중입니다</h1>
      <Link to="/" className="mt-4 inline-block underline">홈으로</Link>
    </section>
  )
}
