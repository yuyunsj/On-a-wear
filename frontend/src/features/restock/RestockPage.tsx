import { Link } from 'react-router'
import { Retry } from '../../shared/ui/Retry'
import { unsupported, useRestockAlerts, useToggleRestock } from './api'

export function RestockPage() {
  const alerts = useRestockAlerts()
  const toggle = useToggleRestock()

  if (alerts.isPending) return <p className="py-16 text-center text-sm text-neutral-500">불러오는 중</p>
  if (alerts.isError) {
    if (unsupported(alerts.error)) return <p className="py-16 text-center text-sm">아직 알림을 신청할 수 없어요</p>
    return <Retry onRetry={alerts.refetch} />
  }
  if (!alerts.data.length) return <p className="py-16 text-center text-sm">신청한 알림이 없어요</p>

  return (
    <ul className="divide-y divide-neutral-200">
      {alerts.data.map((alert) => (
        <li key={alert.optionId} className="flex items-center justify-between gap-4 py-4 text-sm">
          <div>
            <Link to={`/products/${alert.productId}`} className="font-medium">{alert.name}</Link>
            <p className="text-xs text-neutral-500">{alert.color} / {alert.size}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className={alert.available > 0 ? 'text-xs font-semibold text-red-600' : 'text-xs text-neutral-500'}>
              {alert.available > 0 ? '재입고됐어요' : '대기 중'}
            </span>
            <button type="button" className="rounded-full border border-neutral-300 px-3 py-1 text-xs" disabled={toggle.isPending} onClick={() => toggle.mutate({ optionId: alert.optionId, on: false })}>해제</button>
          </div>
        </li>
      ))}
    </ul>
  )
}
