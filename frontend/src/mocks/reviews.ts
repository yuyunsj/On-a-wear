import { http, HttpResponse } from 'msw/http'
import { products } from './data/products'
import type { ReviewItem, ReviewFit } from '../shared/api/types'
const state: ReviewItem[] = products.slice(0,6).map((p,i)=>({id:`review-${p.id}`,productId:p.id,orderId:'order-demo',orderLineId:`line-${p.id}`,authorName:['민지','서연','지우'][i%3],optionColor:'black',optionSize:'M',rating:4+(i%2),fit:(i%3===0?'SMALL':i%3===1?'TRUE_TO_SIZE':'LARGE') as ReviewFit,heightCm:160+i,weightKg:52+i,content:'핏이 예쁘고 소재가 좋아서 만족합니다. 실측과 잘 맞아요.',images:[`/images/${p.categoryId}.svg`],helpfulCount:i+2,helpfulByMe:false,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}))
const csrf = () => HttpResponse.json({headerName:'X-CSRF-TOKEN',token:'mock-token'})
export const reviewHandlers = [
 http.get('/api/me/review-images', csrf),
 http.get('/api/products/:id/reviews/summary', ({params})=>{const rows=state.filter(r=>r.productId===params.id); return HttpResponse.json({averageRating:rows.reduce((a,r)=>a+r.rating,0)/(rows.length||1),totalCount:rows.length,photoCount:rows.filter(r=>r.images.length).length,fitDistribution:{small:rows.filter(r=>r.fit==='SMALL').length,trueToSize:rows.filter(r=>r.fit==='TRUE_TO_SIZE').length,large:rows.filter(r=>r.fit==='LARGE').length},recentPhotos:rows.flatMap(r=>r.images.map(url=>({...r,reviewId:r.id,url}))).slice(0,8)})}),
 http.get('/api/products/:id/reviews', ({params,request})=>{const u=new URL(request.url);let rows=state.filter(r=>r.productId===params.id);if(u.searchParams.get('photoOnly')==='true')rows=rows.filter(r=>r.images.length);return HttpResponse.json({items:rows,total:rows.length,page:Number(u.searchParams.get('page')||1),pageSize:Number(u.searchParams.get('pageSize')||5)})}),
 http.get('/api/me/reviews',()=>HttpResponse.json({items:state})),
 http.post('/api/me/review-images',()=>HttpResponse.json({url:'/images/top.svg'})),
 http.post('/api/me/orders/:orderId/reviews',async({params,request})=>{const body=await request.json() as Partial<ReviewItem>;const item={...body,id:`review-${Date.now()}`,orderId:String(params.orderId),productId:'p01',authorName:'나',optionColor:'black',optionSize:'M',helpfulCount:0,helpfulByMe:false,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()} as ReviewItem;state.unshift(item);return HttpResponse.json(item,{status:201})}),
 http.post('/api/reviews/:id/helpful',({params})=>{const r=state.find(x=>x.id===params.id);if(r){r.helpfulByMe=!r.helpfulByMe;r.helpfulCount+=r.helpfulByMe?1:-1;return HttpResponse.json({helpful:r.helpfulByMe,helpfulCount:r.helpfulCount})}return HttpResponse.json({helpful:false,helpfulCount:0})}),
 http.patch('/api/me/reviews/:id', async ({params,request}) => { const r=state.find(x=>x.id===params.id); if (!r) return HttpResponse.json({message:'리뷰를 찾을 수 없습니다'},{status:404}); const body=await request.json() as Partial<ReviewItem>; Object.assign(r, body, {updatedAt:new Date().toISOString()}); return HttpResponse.json(r) }),
 http.delete('/api/me/reviews/:id', ({params}) => { const i=state.findIndex(x=>x.id===params.id); if(i>=0) state.splice(i,1); return new HttpResponse(null,{status:204}) }),
]
