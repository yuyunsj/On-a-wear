import { useMemo, useSyncExternalStore } from 'react'

const key = (userId: string) => `wishlist:${userId}`
const listeners = new Set<() => void>()

function read(userId?: string) {
  if (!userId) return '[]'
  try {
    return localStorage.getItem(key(userId)) ?? '[]'
  } catch {
    return '[]'
  }
}

function parse(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw)
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export function useWishlist(userId?: string) {
  const raw = useSyncExternalStore(subscribe, () => read(userId))
  return useMemo(() => parse(raw), [raw])
}

export function toggleWish(userId: string, id: string) {
  const ids = parse(read(userId))
  const next = ids.includes(id) ? ids.filter((other) => other !== id) : [id, ...ids]
  try {
    localStorage.setItem(key(userId), JSON.stringify(next))
  } catch {
    return
  }
  listeners.forEach((listener) => listener())
}
