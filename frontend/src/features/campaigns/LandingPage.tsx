import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { api } from '../../shared/api/client'
import { ProductCard } from '../../shared/ui/ProductCard'
import type { ProductSummary } from '../../shared/api/types'
export function LandingPage(){const slug=useParams().slug!;const campaign=useQuery({queryKey:['campaign',slug],queryFn:()=>api<{title:string;description:string;active:boolean}>(`/api/campaigns/${slug}`)});const products=useQuery({queryKey:['campaign-products',slug],queryFn:()=>api<{items: ProductSummary[]}>(`/api/products?campaign=${slug}`)});if(campaign.isPending)return <p>불러오는 중</p>;const c=campaign.data!;return <section><header className="rounded-2xl bg-neutral-900 p-10 text-white"><h1 className="text-3xl font-semibold">{c.title}</h1><p className="mt-3">{c.description}</p></header>{!c.active?<div className="py-16 text-center">종료된 캠페인입니다 <Link to="/products" className="underline">상품 둘러보기</Link></div>:<div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">{products.data?.items.map(p=><ProductCard key={p.id} product={p}/>)}</div>}</section>}
