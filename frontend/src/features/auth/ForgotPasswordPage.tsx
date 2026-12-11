import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { buttonClass, Field } from '../../shared/ui/Field'
import { useRequestReset } from './api'
import { AuthPanel } from './AuthPanel'
import { forgotSchema } from './schemas'

export function ForgotPasswordPage() {
  const request = useRequestReset()
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(forgotSchema) })

  return (
    <AuthPanel title="비밀번호 재설정">
      {request.isSuccess ? (
        <p role="status" className="text-center text-sm">가입한 이메일이라면 재설정 링크를 보냈어요. 메일을 확인해 주세요.</p>
      ) : (
        <form noValidate onSubmit={handleSubmit((values) => request.mutate(values))} className="space-y-4">
          <Field label="이메일" type="email" autoComplete="email" error={formState.errors.email?.message} {...register('email')} />
          {request.error && <p role="alert" className="text-sm text-red-600">{request.error.message}</p>}
          <button className={buttonClass} disabled={request.isPending}>재설정 메일 받기</button>
        </form>
      )}
      <p className="mt-4 text-center text-sm text-neutral-500"><Link to="/login">로그인으로</Link></p>
    </AuthPanel>
  )
}
