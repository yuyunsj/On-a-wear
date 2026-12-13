import type { RouteObject } from 'react-router'
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage'
import { LoginPage } from '../features/auth/LoginPage'
import { CartPage } from '../features/cart/CartPage'
import { CatalogPage } from '../features/catalog/CatalogPage'
import { CheckoutPage } from '../features/checkout/CheckoutPage'
import { PayPage } from '../features/checkout/PayPage'
import { ResultPage } from '../features/checkout/ResultPage'
import { RequireMember } from '../features/auth/RequireMember'
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage'
import { SignupPage } from '../features/auth/SignupPage'
import { MyPageLayout } from '../features/mypage/MyPageLayout'
import { OrderPage } from '../features/mypage/OrderPage'
import { OrdersPage } from '../features/mypage/OrdersPage'
import { ProfilePage } from '../features/mypage/ProfilePage'
import { HomePage } from '../features/products/HomePage'
import { ProductPage } from '../features/products/ProductPage'
import { RestockPage } from '../features/restock/RestockPage'
import { WishlistPage } from '../features/wishlist/WishlistPage'
import { ComingSoon } from './ComingSoon'
import { RouteErrorBoundary } from './ErrorBoundary'
import { Layout } from './Layout'
import { NotFound } from './NotFound'

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    errorElement: <RouteErrorBoundary />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/products', element: <CatalogPage key="catalog" /> },
      { path: '/search', element: <CatalogPage key="search" searching /> },
      { path: '/products/:productId', element: <ProductPage /> },
      {
        element: <RequireMember />,
        children: [
          { path: '/cart', element: <CartPage /> },
          { path: '/checkout/:checkoutId', element: <CheckoutPage /> },
          { path: '/checkout/:checkoutId/pay', element: <PayPage /> },
          { path: '/checkout/:checkoutId/result', element: <ResultPage /> },
          { path: '/wishlist', element: <WishlistPage /> },
        ],
      },
      { path: '/login', element: <LoginPage /> },
      { path: '/signup', element: <SignupPage /> },
      { path: '/password/forgot', element: <ForgotPasswordPage /> },
      { path: '/password/reset', element: <ResetPasswordPage /> },
      {
        element: <RequireMember />,
        children: [
          {
            path: '/mypage',
            element: <MyPageLayout />,
            children: [
              { index: true, element: <OrdersPage /> },
              { path: 'orders/:orderId', element: <OrderPage /> },
              { path: 'restock', element: <RestockPage /> },
              { path: 'profile', element: <ProfilePage /> },
            ],
          },
        ],
      },
      { path: '/support', element: <ComingSoon /> },
      { path: '/terms', element: <ComingSoon /> },
      { path: '/privacy', element: <ComingSoon /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]
