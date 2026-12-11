export function ProductImage({ src, alt }: { src: string | null; alt: string }) {
  return (
    <img
      src={src ?? '/images/placeholder.svg'}
      alt={alt}
      loading="lazy"
      className="aspect-square w-full bg-neutral-100 object-cover"
    />
  )
}
