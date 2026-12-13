import { type FormEvent, useState } from 'react'
import { Link, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router'
import { useMe } from '../features/auth/api'
import { useCart } from '../features/cart/api'
import { BagIcon, HeartIcon, UserIcon } from '../shared/ui/icons'
import { CategoryMenu } from './CategoryMenu'
import { useHideOnScroll } from './useHideOnScroll'

export function Layout() {
  const navigate = useNavigate()
  const { data: me } = useMe()
  const count = useCart(Boolean(me)).data?.count ?? 0
  const { pathname } = useLocation()
  const isHome = pathname === '/'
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
            {pathname !== '/search' && <form role="search" onSubmit={search} className="order-last col-span-3 md:order-none md:w-40 lg:w-64">
              <input
                type="search"
                name="q"
                aria-label="상품 검색"
                placeholder="상품 검색"
                className="w-full rounded-full bg-neutral-100 px-4 py-2 text-sm outline-offset-2"
              />
            </form>}
            <nav className="flex gap-3.5 justify-self-end md:gap-4">
              <Link to="/wishlist" aria-label="찜" title="찜"><HeartIcon /></Link>
              <Link to="/cart" aria-label={count ? `장바구니 ${count}개` : '장바구니'} title="장바구니" className="relative">
                <BagIcon />
                {count > 0 && (
                  <span className="absolute -top-1.5 -right-2 min-w-4 rounded-full bg-neutral-900 px-1 text-center text-[10px] leading-4 font-semibold text-white">{count}</span>
                )}
              </Link>
              <Link to={me ? '/mypage' : '/login'} aria-label={me ? '마이페이지' : '로그인'} title={me ? '마이페이지' : '로그인'}><UserIcon /></Link>
            </nav>
          </div>
        </div>
      </header>
      <ScrollRestoration />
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
