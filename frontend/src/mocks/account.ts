import { http, HttpResponse } from 'msw/http'
import type { OrderDetail, OrderLine, Profile } from '../shared/api/types'
import { mergeGuestCart } from './shop'

export const DEMO = { email: 'demo@onawear.test', password: 'onawear-demo-1' }

type User = Profile & { password: string; active: boolean }
type State = { users: User[]; session: string | null; resets: Record<string, string> }

const KEY = 'mockAccount'

const user = (id: string, email: string, password: string, name: string): User => ({
  id,
  email,
  password,
  name,
  phone: '',
  active: true,
})

function load(): State {
  const saved = localStorage.getItem(KEY)
  if (saved) return JSON.parse(saved)
  return {
    users: [user('u1', DEMO.email, DEMO.password, '데모회원'), user('u2', 'empty@onawear.test', DEMO.password, '새회원')],
    session: null,
    resets: {},
  }
}

const save = (state: State) => localStorage.setItem(KEY, JSON.stringify(state))

export function signInAs(email: string) {
  const state = load()
  state.session = state.users.find((u) => u.email === email)!.id
  save(state)
}

export const currentUserId = () => current().me?.id

export function signOutMock() {
  save({ ...load(), session: null })
}

export function mockResetToken(email: string) {
  const state = load()
  const token = crypto.randomUUID()
  state.resets[token] = state.users.find((u) => u.email === email)!.id
  save(state)
  return token
}

const line = (
  id: string,
  productId: string,
  name: string,
  color: string,
  size: string,
  quantity: number,
  unitPrice: number,
  extra: Partial<OrderLine> = {},
): OrderLine => ({ id, productId, name, color, size, quantity, unitPrice, cancelled: 0, returned: 0, exchanged: 0, sourceRequestId: null, ...extra })

const destination = {
  recipient: '데모회원',
  phone: '010-1234-5678',
  postcode: '04524',
  address: '서울시 중구 세종대로 110',
  detail: '101호',
  memo: '',
}

const order = (
  id: string,
  createdAt: string,
  status: OrderDetail['status'],
  lines: OrderLine[],
  extra: Partial<OrderDetail> = {},
): OrderDetail => {
  const items = lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0)
  const shippingFee = 3000
  return { id, createdAt, status, lines, shippingFee, total: items + shippingFee, refunded: 0, destination, shipment: null, ...extra }
}

const orders: OrderDetail[] = [
  order('ORD-1004', '2026-12-10T05:00:00Z', 'PAID', [line('l1', 'p01', '베이직 티셔츠', 'navy', 'M', 2, 19000)]),
  order('ORD-1003', '2026-12-05T02:30:00Z', 'SHIPPED', [line('l2', 'p10', '치노 팬츠', 'black', 'M', 1, 44000)], {
    shipment: { carrier: '한진택배', trackingNumber: '1234567890', shippedAt: '2026-12-06T01:00:00Z', deliveredAt: null },
  }),
  order(
    'ORD-1002',
    '2026-11-20T08:00:00Z',
    'DELIVERED',
    [line('l3', 'p17', '싱글 울 코트', 'black', 'L', 1, 89000), line('l4', 'p24', '캔버스 스니커즈', 'white', '260', 1, 59000)],
    { shipment: { carrier: 'CJ대한통운', trackingNumber: '9876543210', shippedAt: '2026-11-21T01:00:00Z', deliveredAt: '2026-11-23T06:00:00Z' } },
  ),
  order('ORD-1001', '2026-11-01T11:00:00Z', 'CANCELLED', [line('l5', 'p02', '옥스퍼드 셔츠', 'white', 'S', 1, 24000, { cancelled: 1 })], {
    refunded: 27000,
  }),
]

const PLACED = 'mockOrders'
const placed = (): Record<string, OrderDetail[]> => JSON.parse(localStorage.getItem(PLACED) ?? '{}')

export function addOrder(userId: string, created: OrderDetail) {
  const all = placed()
  localStorage.setItem(PLACED, JSON.stringify({ ...all, [userId]: [created, ...(all[userId] ?? [])] }))
}

const ordersOf = (userId: string) => [...(placed()[userId] ?? []), ...(userId === 'u1' ? orders : [])]

export const currentProfile = () => {
  const { me } = current()
  return me && profile(me)
}

const profile = ({ id, email, name, phone }: User): Profile => ({ id, email, name, phone })
const fail = (status: number, code: string, message: string) => HttpResponse.json({ code, message }, { status })
const unauthorized = () => fail(401, 'AUTH_REQUIRED', '인증 정보를 확인해 주세요.')
const noContent = () => new HttpResponse(null, { status: 204 })

function current() {
  const state = load()
  return { state, me: state.users.find((u) => u.id === state.session && u.active) }
}

const safePath = (raw?: string) => (raw?.startsWith('/') && !raw.startsWith('//') && !raw.includes('\\') ? raw : '/')

function passwordError(password: string, confirmation: string) {
  if (password.length < 10) return fail(400, 'INVALID_PASSWORD', '비밀번호는 10자 이상, 72바이트 이하여야 합니다.')
  if (password !== confirmation) return fail(400, 'PASSWORD_MISMATCH', '비밀번호 확인값이 일치하지 않습니다.')
}

export const accountHandlers = [
  http.post('/api/auth/signup', async ({ request }) => {
    const body = (await request.json()) as Record<string, string>
    const { state } = current()
    const invalid = passwordError(body.password!, body.passwordConfirmation!)
    if (invalid) return invalid
    const email = body.email!.trim().toLowerCase()
    if (state.users.some((u) => u.email === email)) return fail(409, 'EMAIL_IN_USE', '이미 등록된 이메일입니다.')
    const created = user(crypto.randomUUID(), email, body.password!, body.name!.trim())
    state.users.push(created)
    save(state)
    return HttpResponse.json(profile(created), { status: 201 })
  }),
  http.post('/api/auth/login', async ({ request }) => {
    const body = (await request.json()) as Record<string, string>
    const { state } = current()
    const found = state.users.find((u) => u.email === body.email!.trim().toLowerCase())
    if (!found?.active || found.password !== body.password) return unauthorized()
    state.session = found.id
    save(state)
    const redirect = safePath(body.redirect)
    const review = mergeGuestCart(found.id) || redirect.startsWith('/checkout')
    return HttpResponse.json({ profile: profile(found), redirect: review ? '/cart' : redirect, cartReviewRequired: review })
  }),
  http.post('/api/auth/logout', () => {
    signOutMock()
    return noContent()
  }),
  http.post('/api/auth/password-reset-requests', async ({ request }) => {
    const { email } = (await request.json()) as { email: string }
    if (load().users.some((u) => u.email === email && u.active)) {
      console.info(`[가짜 메일] ${location.origin}/password/reset?token=${mockResetToken(email)}`)
    }
    return HttpResponse.json({ message: '이메일 수신 여부를 확인해 주세요.' }, { status: 202 })
  }),
  http.post('/api/auth/password-resets', async ({ request }) => {
    const body = (await request.json()) as Record<string, string>
    const invalid = passwordError(body.password!, body.passwordConfirmation!)
    if (invalid) return invalid
    const { state } = current()
    const found = state.users.find((u) => u.id === state.resets[body.token!])
    if (!found) return fail(400, 'INVALID_RESET_LINK', '유효한 재설정 링크를 다시 요청해 주세요.')
    found.password = body.password!
    delete state.resets[body.token!]
    save({ ...state, session: null })
    return noContent()
  }),
  http.get('/api/me', () => {
    const { me } = current()
    return me ? HttpResponse.json(profile(me)) : unauthorized()
  }),
  http.patch('/api/me', async ({ request }) => {
    const body = (await request.json()) as { name: string; phone: string }
    const { state, me } = current()
    if (!me) return unauthorized()
    Object.assign(me, { name: body.name.trim(), phone: body.phone.trim() })
    save(state)
    return HttpResponse.json(profile(me))
  }),
  http.delete('/api/me', async ({ request }) => {
    const { password } = (await request.json()) as { password: string }
    const { state, me } = current()
    if (!me || me.password !== password) return unauthorized()
    if (ordersOf(me.id).some((order) => order.status !== 'DELIVERED' && order.status !== 'CANCELLED')) {
      return fail(409, 'ACCOUNT_WITHDRAWAL_BLOCKED', '진행 중인 주문이나 처리가 끝난 뒤 탈퇴해 주세요.')
    }
    me.active = false
    save({ ...state, session: null })
    return noContent()
  }),
  http.get('/api/me/orders', ({ request }) => {
    const { me } = current()
    if (!me) return unauthorized()
    const params = new URL(request.url).searchParams
    const page = Number(params.get('page')) || 1
    const size = Number(params.get('pageSize')) || 24
    const mine = ordersOf(me.id)
    const items = mine.slice((page - 1) * size, page * size).map((o) => ({
      id: o.id,
      createdAt: o.createdAt,
      representativeProduct: o.lines[0]!.name,
      total: o.total,
      refunded: o.refunded,
      status: o.status,
    }))
    return HttpResponse.json({ items, page, size, total: mine.length })
  }),
  http.get('/api/me/orders/:id', ({ params }) => {
    const { me } = current()
    if (!me) return unauthorized()
    const found = ordersOf(me.id).find((o) => o.id === params.id)
    return found ? HttpResponse.json(found) : fail(404, 'NOT_FOUND', '대상을 찾을 수 없습니다.')
  }),
]
