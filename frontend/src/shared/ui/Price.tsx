const won = (value: number) => `${value.toLocaleString('ko-KR')}원`

export function Price({ price, originalPrice }: { price: number; originalPrice?: number | null }) {
  const rate = originalPrice ? Math.floor(((originalPrice - price) / originalPrice) * 100) : 0
  if (!originalPrice || rate < 1) return <span>{won(price)}</span>
  return (
    <>
      <del className="block text-xs font-normal text-neutral-400">{won(originalPrice)}</del>
      <span className="mr-1 text-red-600">{rate}%</span>
      <span>{won(price)}</span>
    </>
  )
}
