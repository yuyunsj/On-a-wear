import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { ApiError } from '../../shared/api/client'
import { buttonClass, Field } from '../../shared/ui/Field'
import { useMe, useSignup } from './api'
import { AuthPanel } from './AuthPanel'
import { signupSchema } from './schemas'

export function SignupPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { data: me } = useMe()
  const signup = useSignup()
  const { register, handleSubmit, setError, formState } = useForm({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: '', email: '', password: '', passwordConfirmation: '', termsAccepted: false },
  })
  const errors = formState.errors

  if (me) return <Navigate to="/" replace />

  const submit = handleSubmit((values) =>
    signup.mutate(values, {
      onSuccess: () =>
        navigate({ pathname: '/login', search: params.toString() }, { replace: true, state: { notice: '가입이 완료됐어요. 로그인해 주세요.' } }),
      onError: (error) => {
        if (error instanceof ApiError && error.code === 'EMAIL_IN_USE') setError('email', { message: error.message })
      },
    }),
  )
  const failed = signup.error instanceof ApiError && signup.error.code !== 'EMAIL_IN_USE' && signup.error.message

  return (
    <AuthPanel title="회원가입">
      <form noValidate onSubmit={submit} className="space-y-4">
        <Field label="이름" autoComplete="name" error={errors.name?.message} {...register('name')} />
        <Field label="이메일" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <Field label="비밀번호" type="password" autoComplete="new-password" placeholder="10자 이상" error={errors.password?.message} {...register('password')} />
        <Field label="비밀번호 확인" type="password" autoComplete="new-password" error={errors.passwordConfirmation?.message} {...register('passwordConfirmation')} />
        <div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-neutral-900" {...register('termsAccepted')} />
            (필수) 이용약관과 개인정보 처리방침에 동의합니다
          </label>
          {errors.termsAccepted && <p className="mt-1 text-xs text-red-600">{errors.termsAccepted.message}</p>}
          <p className="mt-1 ml-6 flex gap-3 text-xs text-neutral-500 underline">
            <Link to="/terms" target="_blank">이용약관 보기</Link>
            <Link to="/privacy" target="_blank">처리방침 보기</Link>
          </p>
        </div>
        {failed && <p role="alert" className="text-sm text-red-600">{failed}</p>}
        <button className={buttonClass} disabled={signup.isPending}>가입하기</button>
      </form>
      <p className="mt-4 text-center text-sm text-neutral-500">
        <Link to={{ pathname: '/login', search: params.toString() }}>이미 계정이 있어요</Link>
      </p>
    </AuthPanel>
  )
}
