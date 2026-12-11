import type { ReactNode } from 'react'

const icon = (children: ReactNode, fill = 'none') => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5.5" fill={fill} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
)

export const HeartIcon = ({ filled }: { filled?: boolean }) =>
  icon(<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.500 15.400 12 20 12 20Z" />, filled ? 'currentColor' : 'none')

export const BagIcon = () => icon(<path d="M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2" />)

export const UserIcon = () => icon(<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c.8-3.5 3.6-5 7-5s6.2 1.500 7 5" />)
