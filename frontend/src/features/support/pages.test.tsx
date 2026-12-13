import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { SupportPage, PolicyPage } from './SupportPage'
import { LandingPage } from '../campaigns/LandingPage'
function wrap(node:React.ReactNode,path='/'){const client=new QueryClient({defaultOptions:{queries:{retry:false}}});return render(<MemoryRouter initialEntries={[path]}><QueryClientProvider client={client}>{node}</QueryClientProvider></MemoryRouter>)}
test('고객지원 연락처와 FAQ를 보여준다',async()=>{wrap(<SupportPage/>);expect(await screen.findByText(/support@onawear.test/)).toBeInTheDocument();expect(screen.getByText('배송')).toBeInTheDocument()})
test('약관과 개인정보 정책을 보여준다',()=>{wrap(<PolicyPage type="terms"/>);expect(screen.getByText('이용약관')).toBeInTheDocument();wrap(<PolicyPage type="privacy"/>);expect(screen.getByText('개인정보 처리방침')).toBeInTheDocument()})
test('캠페인 랜딩을 보여준다',async()=>{wrap(<Routes><Route path="/landing/:slug" element={<LandingPage/>}/></Routes>,'/landing/2026-ss-atelier');expect(await screen.findByText('2026-ss-atelier 캠페인')).toBeInTheDocument()})
