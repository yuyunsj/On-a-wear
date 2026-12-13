import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { ProductReviews } from './ProductReviews'
function setup(){const client=new QueryClient({defaultOptions:{queries:{retry:false}}});return render(<MemoryRouter><QueryClientProvider client={client}><ProductReviews productId="p01" /></QueryClientProvider></MemoryRouter>)}
test('리뷰 요약과 핏 분포 바를 보여준다',async()=>{setup();expect(await screen.findByText(/리뷰/)).toBeInTheDocument();expect((await screen.findAllByText(/★/)).length).toBeGreaterThan(0);expect(screen.getByText('작아요')).toBeInTheDocument();expect(screen.getByText('딱 맞아요')).toBeInTheDocument()})
test('포토 리뷰 필터와 라이트박스를 제공한다',async()=>{setup();const toggle=await screen.findByLabelText('포토 리뷰만 보기');fireEvent.click(toggle);const photo=await screen.findByRole('button',{name:'포토 리뷰 크게 보기'});fireEvent.click(photo);expect(await screen.findByRole('dialog',{name:'리뷰 사진'})).toBeInTheDocument()})
test('도움이 돼요 버튼을 누를 수 있다',async()=>{setup();const button=await screen.findByRole('button',{name:/도움이 돼요/});fireEvent.click(button);await waitFor(()=>expect(button).toBeInTheDocument())})
