import type { RouteObject } from 'react-router'
import { HomePage } from '../features/products/HomePage'
import { ComingSoon } from './ComingSoon'
import { Layout } from './Layout'
import { NotFound } from './NotFound'

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      ...['/products', '/products/:productId', '/search', '/cart', '/login'].map((path) => ({
        path,
        element: <ComingSoon />,
      })),
      { path: '/support', element: <ComingSoon /> },
      { path: '/terms', element: <ComingSoon /> },
      { path: '/privacy', element: <ComingSoon /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]
