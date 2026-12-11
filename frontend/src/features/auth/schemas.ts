import { z } from 'zod'

export const email = z.string().trim().regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, '이메일 형식을 확인해 주세요')

const newPassword = z
  .string()
  .min(10, '비밀번호는 10자 이상이어야 해요')
  .refine((value) => new TextEncoder().encode(value).length <= 72, '비밀번호가 너무 길어요')

const passwords = { password: newPassword, passwordConfirmation: z.string() }

const same = (value: { password: string; passwordConfirmation: string }) => value.password === value.passwordConfirmation
const mismatch = { path: ['passwordConfirmation'], message: '비밀번호가 서로 달라요', when: () => true }

export const loginSchema = z.object({ email, password: z.string().min(1, '비밀번호를 입력해 주세요') })

export const signupSchema = z
  .object({
    name: z.string().trim().min(1, '이름을 입력해 주세요').max(80, '이름은 80자까지예요'),
    email,
    ...passwords,
    termsAccepted: z.boolean().refine(Boolean, '필수 약관에 동의해 주세요'),
  })
  .refine(same, mismatch)

export const forgotSchema = z.object({ email })

export const resetSchema = z.object(passwords).refine(same, mismatch)

export function safePath(raw: string | null) {
  return raw?.startsWith('/') && !raw.startsWith('//') && !raw.includes('\\') ? raw : '/'
}
