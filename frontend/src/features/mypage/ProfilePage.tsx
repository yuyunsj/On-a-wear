import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'
import { ApiError } from '../../shared/api/client'
import type { Profile } from '../../shared/api/types'
import { buttonClass, Field } from '../../shared/ui/Field'
import { useMe } from '../auth/api'
import { useDeactivate, useLogout, useUpdateProfile } from './api'

const schema = z.object({
  name: z.string().trim().min(1, '이름을 입력해 주세요').max(80, '이름은 80자까지예요'),
  phone: z.string().trim().max(30, '연락처는 30자까지예요'),
})

export function ProfilePage() {
  const { data: me } = useMe()
  return me ? <ProfileForms me={me} /> : null
}

function ProfileForms({ me }: { me: Profile }) {
  const navigate = useNavigate()
  const client = useQueryClient()
  const update = useUpdateProfile()
  const logout = useLogout()
  const deactivate = useDeactivate()
  const profile = useForm({ resolver: zodResolver(schema), defaultValues: { name: me.name, phone: me.phone ?? '' } })
  const leave = useForm({ defaultValues: { password: '' } })

  async function goHome() {
    await navigate('/', { flushSync: true })
    client.setQueryData(['me'], null)
    client.removeQueries({ queryKey: ['my'] })
    client.resetQueries({ queryKey: ['cart'] })
  }

  const wrongPassword = deactivate.error instanceof ApiError && deactivate.error.status === 401

  return (
    <div className="space-y-12">
      <section>
        <p className="text-sm text-neutral-500">이메일</p>
        <p className="mb-4 text-sm">{me.email}</p>
        <form noValidate onSubmit={profile.handleSubmit((values) => update.mutate(values))} className="space-y-4">
          <Field label="이름" autoComplete="name" error={profile.formState.errors.name?.message} {...profile.register('name')} />
          <Field label="연락처" type="tel" autoComplete="tel" error={profile.formState.errors.phone?.message} {...profile.register('phone')} />
          {update.isSuccess && <p role="status" className="text-sm">저장했어요</p>}
          {update.error && <p role="alert" className="text-sm text-red-600">{update.error.message}</p>}
          <button className={buttonClass} disabled={update.isPending}>저장</button>
        </form>
        <button
          type="button"
          onClick={() => logout.mutate(undefined, { onSuccess: goHome })}
          disabled={logout.isPending}
          className="mt-3 w-full rounded-full border border-neutral-300 px-6 py-3 text-sm hover:border-neutral-900"
        >
          로그아웃
        </button>
        {logout.error && <p role="alert" className="mt-2 text-sm text-red-600">{logout.error.message}</p>}
      </section>
      <section className="border-t border-neutral-200 pt-8">
        <h2 className="font-semibold">회원 탈퇴</h2>
        <p className="mt-2 text-sm text-neutral-500">
          탈퇴하면 다시 로그인할 수 없고, 같은 이메일로 다시 가입할 수 없어요. 진행 중인 주문이나 처리가 있다면 먼저{' '}
          <Link to="/support" className="underline">고객지원</Link>에 문의해 주세요.
        </p>
        <form
          noValidate
          onSubmit={leave.handleSubmit((values) => deactivate.mutate(values, { onSuccess: goHome }))}
          className="mt-4 space-y-3"
        >
          <Field label="비밀번호 확인" type="password" autoComplete="current-password" {...leave.register('password')} />
          {deactivate.error && (
            <p role="alert" className="text-sm text-red-600">{wrongPassword ? '비밀번호를 확인해 주세요' : deactivate.error.message}</p>
          )}
          <button className="text-sm text-red-600 underline" disabled={deactivate.isPending}>회원 탈퇴</button>
        </form>
      </section>
    </div>
  )
}
