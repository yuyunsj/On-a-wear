import { createElement, useEffect, useState } from 'react'

export function ModelViewer({ src, alt, zoom }: { src: string; alt: string; zoom?: boolean }) {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    import('@google/model-viewer')
  }, [])

  useEffect(() => {
    if (!element) return
    const show = () => setLoaded(true)
    element.addEventListener('load', show)
    return () => element.removeEventListener('load', show)
  }, [element])

  return createElement('model-viewer', {
    ref: setElement,
    src,
    alt,
    'auto-rotate': '',
    'auto-rotate-delay': '0',
    'rotation-per-second': '60deg',
    'camera-controls': '',
    ...(!zoom && { 'disable-zoom': '' }),
    'touch-action': 'pan-y',
    'interaction-prompt': 'none',
    style: { '--progress-bar-color': 'transparent' },
    class: `absolute inset-0 block h-full w-full bg-neutral-100 transition-opacity ${loaded ? 'opacity-100' : 'opacity-0'}`,
  })
}
