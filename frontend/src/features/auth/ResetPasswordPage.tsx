import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ApiError } from '../../shared/api/client'
import { buttonClass, Field } from '../../shared/ui/Field'
import { useResetPassword } from './api'
import { AuthPanel } from './AuthPanel'
import { resetSchema } from './schemas'

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token')
  const reset = useResetPassword()
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(resetSchema) })

  if (!token || (reset.error instanceof ApiError && reset.error.code === 'INVALID_RESET_LINK')) {
    return (
      <AuthPanel title="새 비밀번호">
        <p role="alert" className="text-center text-sm">링크가 만료됐거나 올바르지 않아요.</p>
        <Link to="/password/forgot" className={`${buttonClass} mt-6 block text-center`}>재설정 다시 요청</Link>
      </AuthPanel>
    )
  }

  const submit = handleSubmit((values) =>
    reset.mutate(
      { token, ...values },
      { onSuccess: () => navigate('/login', { replace: true, state: { notice: '비밀번호를 변경했어요. 로그인해 주세요.' } }) },
    ),
  )

  return (
    <AuthPanel title="새 비밀번호">
      <form noValidate onSubmit={submit} className="space-y-4">
        <Field label="새 비밀번호" type="password" autoComplete="new-password" placeholder="10자 이상" error={formState.errors.password?.message} {...register('password')} />
        <Field label="새 비밀번호 확인" type="password" autoComplete="new-password" error={formState.errors.passwordConfirmation?.message} {...register('passwordConfirmation')} />
        {reset.error && <p role="alert" className="text-sm text-red-600">{reset.error.message}</p>}
        <button className={buttonClass} disabled={reset.isPending}>비밀번호 변경</button>
      </form>
    </AuthPanel>
  )
}
