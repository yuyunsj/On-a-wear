export function Retry({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="py-24 text-center">
      <p className="text-sm">정보를 불러오지 못했어요</p>
      <button type="button" onClick={() => onRetry()} className="mt-4 rounded-full border border-neutral-300 px-6 py-2 text-sm hover:border-neutral-900">
        다시 시도
      </button>
    </div>
  )
}
