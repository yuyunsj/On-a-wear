import { useEffect, useState } from 'react'

export function useHideOnScroll(threshold = 80) {
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    let last = window.scrollY
    const update = () => {
      const current = window.scrollY
      if (current !== last) setHidden(current > last && current > threshold)
      last = current
    }
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [threshold])

  return hidden
}
