import { Link } from 'react-router'

export function NotFound() {
  return (
    <section className="py-24 text-center">
      <h1 className="text-xl font-semibold">페이지를 찾을 수 없습니다</h1>
      <Link to="/" className="mt-4 inline-block underline">홈으로</Link>
    </section>
  )
}
