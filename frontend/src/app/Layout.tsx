import { type FormEvent, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import { CategoryMenu } from './CategoryMenu'
import { useHideOnScroll } from './useHideOnScroll'

export function Layout() {
  const navigate = useNavigate()
  const isHome = useLocation().pathname === '/'
  const [menuOpen, setMenuOpen] = useState(false)
  const hidden = useHideOnScroll() && !menuOpen

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const q = String(new FormData(event.currentTarget).get('q'))
    navigate({ pathname: '/search', search: new URLSearchParams({ q }).toString() })
    event.currentTarget.reset()
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header
        data-hidden={hidden}
        className="sticky top-0 z-20 border-b border-neutral-200 bg-white transition-transform duration-300 has-[input:focus]:translate-y-0 has-[a:focus-visible]:translate-y-0 has-[button:focus-visible]:translate-y-0 data-[hidden=true]:-translate-y-full motion-reduce:transition-none"
      >
        <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-x-3 gap-y-2 px-4 py-3">
          {isHome ? <div /> : <CategoryMenu open={menuOpen} onOpenChange={setMenuOpen} />}
          <Link to="/" className="text-lg font-bold tracking-tight">On-a-wear</Link>
          <div className="contents md:flex md:items-center md:justify-end md:gap-5">
            <form role="search" onSubmit={search} className="order-last col-span-3 md:order-none md:w-40 lg:w-64">
              <input
                type="search"
                name="q"
                aria-label="상품 검색"
                placeholder="상품 검색"
                className="w-full rounded-full bg-neutral-100 px-4 py-2 text-sm outline-offset-2"
              />
            </form>
            <nav className="flex gap-3 justify-self-end text-sm whitespace-nowrap md:gap-4">
              <Link to="/cart">장바구니</Link>
              <Link to="/login">로그인</Link>
            </nav>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Outlet />
      </main>
      <footer className="border-t border-neutral-200">
        <div className="mx-auto flex max-w-6xl flex-wrap gap-4 px-4 py-6 text-xs text-neutral-500">
          <Link to="/support">고객지원</Link>
          <Link to="/terms">이용약관</Link>
          <Link to="/privacy">개인정보 처리방침</Link>
        </div>
      </footer>
    </div>
  )
}
