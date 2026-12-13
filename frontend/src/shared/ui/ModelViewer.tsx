import { createElement, useEffect, useState } from 'react'

export function ModelViewer({ src, alt, zoom }: { src: string; alt: string; zoom?: boolean }) {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    import('@google/model-viewer').catch(() => {
      if (active) setFailed(true)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    setLoaded(false)
    setFailed(false)
  }, [src])

  useEffect(() => {
    if (!element) return
    const show = () => setLoaded(true)
    const fail = () => setFailed(true)
    element.addEventListener('load', show)
    element.addEventListener('error', fail)
    return () => {
      element.removeEventListener('load', show)
      element.removeEventListener('error', fail)
    }
  }, [element])

  if (failed) return null

  return createElement('model-viewer', {
    ref: (node: HTMLElement | null) => { setElement(node); if (node) node.setAttribute('src', src) },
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
