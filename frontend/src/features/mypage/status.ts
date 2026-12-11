import type { OrderStatus } from '../../shared/api/types'

export const orderStatus: Record<OrderStatus, string> = {
  PAID: '결제 완료',
  PREPARING: '상품 준비 중',
  SHIPPED: '배송 중',
  DELIVERED: '배송 완료',
  CANCELLED: '취소됨',
}

export const date = (value: string) => new Date(value).toLocaleDateString('ko-KR')
