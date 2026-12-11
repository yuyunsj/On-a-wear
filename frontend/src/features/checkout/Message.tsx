import type { ReactNode } from 'react'

export function Message({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-xl font-semibold">{title}</h1>
      <div className="mt-6 flex flex-col items-center gap-3 text-sm">{children}</div>
    </section>
  )
}

export const primary = 'rounded-full bg-neutral-900 px-8 py-3 text-sm font-semibold text-white'
