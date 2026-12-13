import { Link, isRouteErrorResponse, useRouteError } from 'react-router'

export function RouteErrorBoundary() {
  const error = useRouteError()
  const message = isRouteErrorResponse(error) && error.status === 404
    ? '페이지를 찾을 수 없습니다.'
    : '페이지를 불러오지 못했습니다.'

  return (
    <main className="grid min-h-screen place-items-center px-6">
      <div className="text-center">
        <p className="text-sm text-neutral-500">{message}</p>
        <div className="mt-5 flex justify-center gap-4 text-sm">
          <button type="button" className="underline" onClick={() => window.location.reload()}>새로고침</button>
          <Link to="/" className="underline">홈으로</Link>
        </div>
      </div>
    </main>
  )
}
