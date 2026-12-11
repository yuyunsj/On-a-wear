import { type FormEvent, useState } from 'react'
import type { Category } from '../../shared/api/types'

const field = 'rounded-full border border-neutral-300 bg-white px-3 py-2 text-sm'

type Props = {
  params: URLSearchParams
  categories: Category[]
  options?: { colors: string[]; sizes: string[] }
  searching: boolean
  onChange: (changes: Record<string, string>) => void
}

export function Filters({ params, categories, options, searching, onChange }: Props) {
  const [invalid, setInvalid] = useState(false)

  function applyPrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const min = String(data.get('minPrice'))
    const max = String(data.get('maxPrice'))
    const inputs = [...event.currentTarget.querySelectorAll('input')]
    const wrong =
      inputs.some((i) => i.validity.badInput) || [min, max].some((v) => !/^[0-9]*$/.test(v)) || (!!min && !!max && Number(min) > Number(max))
    setInvalid(wrong)
    if (!wrong) onChange({ minPrice: min, maxPrice: max })
  }

  const select = (name: string, label: string, choices: [string, string][]) => (
    <select aria-label={label} className={field} value={params.get(name) ?? choices[0]![0]} onChange={(e) => onChange({ [name]: e.target.value })}>
      {choices.map(([value, text]) => (
        <option key={value} value={value}>{text}</option>
      ))}
    </select>
  )

  const prices: [string, string][] = [['price-asc', '낮은 가격순'], ['price-desc', '높은 가격순']]
  const sorts: [string, string][] = searching
    ? [['', '관련도순'], ['newest', '최신순'], ...prices]
    : [['', '최신순'], ...prices]

  return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      {select('category', '분류', [['', '모든 분류'], ...categories.map((c): [string, string] => [c.id, c.name])])}
      {options && select('color', '색상', [['', '모든 색상'], ...options.colors.map((c): [string, string] => [c, c])])}
      {options && select('size', '사이즈', [['', '모든 사이즈'], ...options.sizes.map((s): [string, string] => [s, s])])}
      <form key={`${params.get('minPrice')}-${params.get('maxPrice')}`} onSubmit={applyPrice} noValidate className="flex items-center gap-1">
        <input type="number" min="0" name="minPrice" aria-label="최소 가격" placeholder="최소 가격" defaultValue={params.get('minPrice') ?? ''} className={`${field} w-28`} />
        <span aria-hidden="true">~</span>
        <input type="number" min="0" name="maxPrice" aria-label="최대 가격" placeholder="최대 가격" defaultValue={params.get('maxPrice') ?? ''} className={`${field} w-28`} />
        <button type="submit" className={`${field} hover:border-neutral-900`}>적용</button>
      </form>
      <label className="flex items-center gap-1.5 px-1 text-sm">
        <input type="checkbox" className="size-4 accent-neutral-900" checked={params.get('inStock') === 'true'} onChange={(e) => onChange({ inStock: e.target.checked ? 'true' : '' })} />
        품절 제외
      </label>
      <div className="ml-auto">{select('sort', '정렬', sorts)}</div>
      {invalid && <p role="alert" className="w-full text-sm text-red-600">가격 범위를 확인해 주세요</p>}
    </div>
  )
}
