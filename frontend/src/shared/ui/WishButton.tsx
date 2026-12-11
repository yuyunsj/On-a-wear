import { useMemberOnly } from '../../features/auth/useMemberOnly'
import { toggleWish, useWishlist } from '../wishlist'
import { HeartIcon } from './icons'

export function WishButton({ id, name, className = '' }: { id: string; name: string; className?: string }) {
  const member = useMemberOnly()
  const wished = useWishlist(member.me?.id).includes(id)
  return (
    <>
      <button
        type="button"
        aria-label={`${name} 찜하기`}
        aria-pressed={wished}
        onClick={() => member.run(() => toggleWish(member.me!.id, id))}
        className={`grid size-9 place-items-center rounded-full bg-white/85 transition-transform hover:scale-110 active:scale-90 aria-pressed:text-red-600 ${className}`}
      >
        <HeartIcon filled={wished} />
      </button>
      {member.prompt}
    </>
  )
}
