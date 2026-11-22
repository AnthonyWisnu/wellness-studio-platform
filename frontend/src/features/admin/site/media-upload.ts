import { api, type MediaAsset } from '../../../shared/api'

const MAX_CMS_IMAGE_DIMENSION = 1600
const OPTIMIZE_SIZE_THRESHOLD_BYTES = 350 * 1024

/** Memperkecil dimensi gambar beresolusi besar dan mengonversinya ke WebP sebelum diunggah ke CMS. */
export async function optimizeImageForCms(file: File): Promise<File> {
  if (file.size <= OPTIMIZE_SIZE_THRESHOLD_BYTES) return file
  const bitmapUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Gagal membaca dimensi gambar'))
      el.src = bitmapUrl
    })
    const scale = Math.min(1, MAX_CMS_IMAGE_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight))
    if (scale === 1 && file.type === 'image/webp') return file
    const canvas = window.document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.84))
    if (!blob || blob.size >= file.size) return file
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'media'
    return new File([blob], `${baseName}.webp`, { type: 'image/webp' })
  } catch {
    return file
  } finally {
    URL.revokeObjectURL(bitmapUrl)
  }
}

export async function uploadCmsImage(file: File): Promise<MediaAsset> {
  const prepared = await optimizeImageForCms(file)
  const form = new FormData()
  form.append('file', prepared)
  return api<MediaAsset>('/admin/media', { method: 'POST', body: form })
}
