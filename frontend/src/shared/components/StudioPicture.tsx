import type { ImgHTMLAttributes } from 'react'

type StudioPictureProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  src: string
}

/**
 * Menyajikan WebP dengan fallback JPEG/PNG untuk aset statis lokal `/images/*`,
 * sekaligus meneruskan URL media dinamis (`/api/v1/public/media/*`) secara langsung.
 */
export function StudioPicture({ src, alt = '', ...imgProps }: StudioPictureProps) {
  const isLocalStatic = /^\/images\/[^?]+\.(jpg|jpeg|png)$/i.test(src)
  if (!isLocalStatic) {
    return <img src={src} alt={alt} {...imgProps} />
  }
  const webpSrc = src.replace(/\.(jpg|jpeg|png)$/i, '.webp')
  return (
    <picture>
      <source srcSet={webpSrc} type="image/webp" />
      <img src={src} alt={alt} {...imgProps} />
    </picture>
  )
}
