import { z } from 'zod'

const required = (message: string) => z.string().trim().min(1, message)
const phone = z
  .string()
  .trim()
  .refine((value) => /^[0-9+() -]{8,30}$/.test(value) && value.replace(/\D/g, '').length >= 8, '연락처를 확인해 주세요')

export const checkoutSchema = z.object({
  buyerName: required('이름을 입력해 주세요').max(80),
  buyerEmail: z.string().trim().pipe(z.email('이메일 형식을 확인해 주세요')),
  buyerPhone: phone,
  recipient: required('받는 사람을 입력해 주세요').max(80),
  phone,
  postcode: z.string().trim().regex(/^[0-9]{5}$/, '우편번호 5자리를 입력해 주세요'),
  address: required('주소를 입력해 주세요').max(240),
  detail: z.string().trim().max(180),
  memo: z.string().trim().max(300),
})

export type CheckoutForm = z.infer<typeof checkoutSchema>
