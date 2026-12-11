import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { ApiError } from '../../shared/api/client'
import { buttonClass, Field } from '../../shared/ui/Field'
import { useLogin, useMe } from './api'
import { AuthPanel } from './AuthPanel'
import { loginSchema, safePath } from './schemas'

export function LoginPage() {
  const navigate = useNavigate()
  const notice: string | undefined = useLocation().state?.notice
  const [params] = useSearchParams()
  const redirect = safePath(params.get('redirect'))
  const { data: me } = useMe()
  const login = useLogin()
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(loginSchema) })

  if (me && login.isIdle) return <Navigate to="/" replace />

  const submit = handleSubmit((values) =>
    login.mutate(
      { ...values, redirect },
      {
        onSuccess: (result) =>
          navigate(safePath(result.redirect), {
            replace: true,
            state: result.cartReviewRequired ? { notice: '주문하기 전에 장바구니를 다시 확인해 주세요.' } : undefined,
          }),
      },
    ),
  )
  const failed = login.error instanceof ApiError && login.error.status === 401 ? '이메일과 비밀번호를 확인해 주세요' : login.error?.message

  return (
    <AuthPanel title="로그인">
      {notice && <p role="status" className="mb-4 rounded-md bg-neutral-100 px-3 py-2 text-sm">{notice}</p>}
      <form noValidate onSubmit={submit} className="space-y-4">
        <Field label="이메일" type="email" autoComplete="email" error={formState.errors.email?.message} {...register('email')} />
        <Field label="비밀번호" type="password" autoComplete="current-password" error={formState.errors.password?.message} {...register('password')} />
        {failed && <p role="alert" className="text-sm text-red-600">{failed}</p>}
        <button className={buttonClass} disabled={login.isPending}>로그인</button>
      </form>
      <p className="mt-4 flex justify-center gap-4 text-sm text-neutral-500">
        <Link to={{ pathname: '/signup', search: params.toString() }}>회원가입</Link>
        <Link to="/password/forgot">비밀번호 찾기</Link>
      </p>
    </AuthPanel>
  )
}
