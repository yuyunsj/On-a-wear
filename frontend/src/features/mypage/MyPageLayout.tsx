import { NavLink, Outlet, useLocation } from 'react-router'

const tab = ({ isActive }: { isActive: boolean }) =>
  `border-b-2 px-1 pb-3 text-sm ${isActive ? 'border-neutral-900 font-semibold' : 'border-transparent text-neutral-500'}`

export function MyPageLayout() {
  const { pathname } = useLocation()
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-xl font-semibold">마이페이지</h1>
      <nav aria-label="마이페이지 메뉴" className="mt-6 mb-6 flex gap-6 border-b border-neutral-200">
        <NavLink to="/mypage" className={() => tab({ isActive: pathname === '/mypage' || pathname.startsWith('/mypage/orders') })}>주문 내역</NavLink>
        <NavLink to="/mypage/restock" className={tab}>재입고 알림</NavLink>
        <NavLink to="/mypage/profile" className={tab}>회원정보</NavLink>
        <NavLink to="/mypage/reviews" className={tab}>리뷰 관리</NavLink>
        <NavLink to="/mypage/addresses" className={tab}>배송지 관리</NavLink>
      </nav>
      <Outlet />
    </div>
  )
}
