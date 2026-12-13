import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

type ToastContextValue = { show: (message: string) => void }
const ToastContext = createContext<ToastContextValue | null>(null)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('')
  const show = useCallback((value: string) => { setMessage(value); window.setTimeout(() => setMessage(''), 3000) }, [])
  const value = useMemo(() => ({ show }), [show])
  return <ToastContext.Provider value={value}>{children}{message && <div role="status" className="fixed right-4 bottom-4 z-50 rounded-lg bg-[#141413] px-4 py-3 text-sm text-white shadow-lg">{message}</div>}</ToastContext.Provider>
}
export function useToast() { const context = useContext(ToastContext); if (!context) throw new Error('useToast must be used within ToastProvider'); return context }
