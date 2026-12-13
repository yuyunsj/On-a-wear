import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router'
import { buttonClass } from '../../shared/ui/Field'
import { useMe } from './api'

function LoginPrompt({ onClose }: { onClose: () => void }) {
  const { pathname, search } = useLocation()

  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="login-prompt" className="w-full max-w-xs rounded-2xl bg-white p-6 text-center" onClick={(e) => e.stopPropagation()}>
        <h2 id="login-prompt" className="text-base font-semibold">로그인이 필요해요</h2>
        <p className="mt-2 text-sm text-neutral-500">로그인하면 보던 화면으로 돌아와요.</p>
        <Link autoFocus to={{ pathname: '/login', search: new URLSearchParams({ redirect: pathname + search }).toString() }} className={`${buttonClass} mt-5 block`}>
          로그인
        </Link>
        <button type="button" className="mt-3 text-sm text-neutral-500 underline" onClick={onClose}>닫기</button>
      </div>
    </div>,
    document.body,
  )
}

export function useMemberOnly() {
  const { data: me } = useMe()
  const [open, setOpen] = useState(false)
  const pending = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (me === undefined || !pending.current) return
    const action = pending.current
    pending.current = null
    if (me) action()
    else setOpen(true)
  }, [me])

  return {
    me,
    run(action: () => void) {
      if (me) action()
      else if (me === null) setOpen(true)
      else pending.current = action
    },
    prompt: open && !me ? <LoginPrompt onClose={() => setOpen(false)} /> : null,
  }
}
