import type { ReactNode } from 'react'

export function AuthPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mx-auto w-full max-w-sm py-10">
      <h1 className="mb-6 text-center text-xl font-semibold">{title}</h1>
      {children}
    </section>
  )
}
