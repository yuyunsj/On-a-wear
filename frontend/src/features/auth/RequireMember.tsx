import { Navigate, Outlet, useLocation } from 'react-router'
import { Retry } from '../../shared/ui/Retry'
import { useMe } from './api'

export function RequireMember() {
  const me = useMe()
  const { pathname, search } = useLocation()

  if (me.data) return <Outlet />
  if (me.isPending) return <p className="py-24 text-center text-sm text-neutral-500">불러오는 중</p>
  if (me.isError) return <Retry onRetry={me.refetch} />
  return <Navigate to={{ pathname: '/login', search: new URLSearchParams({ redirect: pathname + search }).toString() }} replace />
}
