import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw/http'
import { DEMO, mockResetToken, signInAs } from '../../mocks/account'
import { server } from '../../mocks/server'
import { renderAt } from '../../test/renderAt'

const type = async (label: string, value: string) => userEvent.type(await screen.findByLabelText(label), value)
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

async function login(email: string, password: string) {
  await type('이메일', email)
  await type('비밀번호', password)
  await press('로그인')
}

test('로그인하지 않고 마이페이지에 가면 로그인 화면으로 보내고, 로그인하면 돌아온다', async () => {
  const router = renderAt('/mypage')
  await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  await login(DEMO.email, DEMO.password)
  await waitFor(() => expect(router.state.location.pathname).toBe('/mypage'))
  expect(await screen.findByRole('link', { name: '마이페이지' })).toBeInTheDocument()
})

test('비밀번호가 틀리면 안내하고 화면에 남는다', async () => {
  const router = renderAt('/login')
  await login(DEMO.email, 'wrong-password')
  expect(await screen.findByRole('alert')).toHaveTextContent('이메일과 비밀번호를 확인해 주세요')
  expect(router.state.location.pathname).toBe('/login')
})

test('바깥 주소로 보내는 redirect는 무시하고 홈으로 간다', async () => {
  const router = renderAt('/login?redirect=//evil.example')
  await login(DEMO.email, DEMO.password)
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
})

test('이미 로그인한 사람이 로그인 화면에 오면 홈으로 보낸다', async () => {
  signInAs(DEMO.email)
  const router = renderAt('/login')
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
})

test('가입 양식의 누락과 불일치를 항목마다 알려준다', async () => {
  renderAt('/signup')
  await type('이메일', 'abc')
  await type('비밀번호', 'short')
  await type('비밀번호 확인', 'other')
  await press('가입하기')
  expect(await screen.findByText('이름을 입력해 주세요')).toBeInTheDocument()
  expect(screen.getByText('이메일 형식을 확인해 주세요')).toBeInTheDocument()
  expect(screen.getByText('비밀번호는 10자 이상이어야 해요')).toBeInTheDocument()
  expect(screen.getByText('비밀번호가 서로 달라요')).toBeInTheDocument()
  expect(screen.getByText('필수 약관에 동의해 주세요')).toBeInTheDocument()
})

async function signup(email: string) {
  await type('이름', '새회원')
  await type('이메일', email)
  await type('비밀번호', 'long-password-1')
  await type('비밀번호 확인', 'long-password-1')
  await userEvent.click(screen.getByRole('checkbox', { name: /약관/ }))
  await press('가입하기')
}

test('이용 중인 이메일은 이메일 항목에 표시한다', async () => {
  renderAt('/signup')
  await signup(DEMO.email)
  expect(await screen.findByText('이미 등록된 이메일입니다.')).toBeInTheDocument()
  expect(screen.getByLabelText('이메일')).toHaveAttribute('aria-invalid', 'true')
})

test('가입하면 로그인 화면에서 완료를 알리고, 가던 곳을 유지한다', async () => {
  const router = renderAt('/signup?redirect=%2Fmypage%2Fprofile')
  await signup('new@onawear.test')
  expect(await screen.findByText('가입이 완료됐어요. 로그인해 주세요.')).toBeInTheDocument()
  await login('new@onawear.test', 'long-password-1')
  await waitFor(() => expect(router.state.location.pathname).toBe('/mypage/profile'))
})

test('재설정 메일을 요청하면 수신 확인을 안내한다', async () => {
  renderAt('/password/forgot')
  await type('이메일', DEMO.email)
  await press('재설정 메일 받기')
  expect(await screen.findByText(/메일을 확인해 주세요/)).toBeInTheDocument()
})

test('만료된 재설정 링크는 다시 요청하게 한다', async () => {
  renderAt('/password/reset?token=old')
  await type('새 비밀번호', 'brand-new-pass-1')
  await type('새 비밀번호 확인', 'brand-new-pass-1')
  await press('비밀번호 변경')
  expect(await screen.findByRole('link', { name: '재설정 다시 요청' })).toHaveAttribute('href', '/password/forgot')
})

test('재설정하면 새 비밀번호로 로그인할 수 있다', async () => {
  const router = renderAt(`/password/reset?token=${mockResetToken(DEMO.email)}`)
  await type('새 비밀번호', 'brand-new-pass-1')
  await type('새 비밀번호 확인', 'brand-new-pass-1')
  await press('비밀번호 변경')
  expect(await screen.findByText('비밀번호를 변경했어요. 로그인해 주세요.')).toBeInTheDocument()
  await login(DEMO.email, 'brand-new-pass-1')
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
})

test('로그인 확인에 실패하면 다시 시도를 준다', async () => {
  signInAs(DEMO.email)
  server.use(http.get('/api/me', () => HttpResponse.error(), { once: true }))
  renderAt('/mypage')
  await userEvent.click(await screen.findByRole('button', { name: '다시 시도' }))
  expect(await screen.findByRole('heading', { name: '마이페이지' })).toBeInTheDocument()
})
