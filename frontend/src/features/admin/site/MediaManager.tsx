import { useState, type ChangeEvent } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { api, type MediaAsset, type SiteDocument } from '../../../shared/api'
import { errorMessage } from '../../../shared/errors'
import { useConfirm } from '../../../shared/confirm-context'

type Props = {
  media: MediaAsset[]
  setMedia: (next: MediaAsset[]) => void
  document: SiteDocument
  show: (message: string) => void
}
const MAX_CMS_IMAGE_DIMENSION = 1600
const OPTIMIZE_SIZE_THRESHOLD_BYTES = 350 * 1024

/** Memperkecil dimensi gambar beresolusi terlalu besar dan mengonversinya ke WebP sebelum diunggah ke CMS. */
async function optimizeImageForCms(file: File): Promise<File> {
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
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.84),
    )
    if (!blob || blob.size >= file.size) return file
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'media'
    return new File([blob], `${baseName}.webp`, { type: 'image/webp' })
  } catch {
    return file
  } finally {
    URL.revokeObjectURL(bitmapUrl)
  }
}

export function MediaManager({ media, setMedia, document, show }: Props) {
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setBusy(true)
    try {
      const prepared = await optimizeImageForCms(file)
      const form = new FormData()
      form.append('file', prepared)
      const asset = await api<MediaAsset>('/admin/media', { method: 'POST', body: form })
      setMedia([asset, ...media])
      show('Gambar diunggah. Pilih pemakaiannya dalam draf.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
      event.target.value = ''
    }
  }
  async function remove(asset: MediaAsset) {
    if (
      !(await confirm({
        title: 'Hapus gambar?',
        description: `${asset.filename} akan dihapus dari pustaka media.`,
        confirmLabel: 'Hapus gambar',
        tone: 'danger',
      }))
    )
      return
    setBusy(true)
    try {
      await api(`/admin/media/${asset.id}`, { method: 'DELETE' })
      setMedia(media.filter((item) => item.id !== asset.id))
      show('Gambar dihapus.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  const selected = new Set([
    document.profile.logoMediaId,
    document.profile.heroMediaId,
    ...document.profile.galleryMediaIds,
    ...Object.values(document.pages).flatMap((sections) =>
      sections.flatMap((section) => section.items.map((item) => item.mediaId)),
    ),
  ])
  return (
    <section className="panel live-form">
      <h3>Pustaka gambar</h3>
      <p>
        JPG, PNG, atau WebP maksimal 5 MB. Gambar yang dipakai draf atau situs terbit tidak dapat
        dihapus.
      </p>
      <label className="studio-upload-label">
        <ImagePlus size={18} /> Pilih gambar
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(event) => void upload(event)}
        />
      </label>
      <div className="site-media-list">
        {media.map((asset) => (
          <div className="site-media-item" key={asset.id}>
            <img src={asset.url} alt="" />
            <span>
              {asset.filename}
              <small>
                {asset.used || selected.has(asset.id) ? 'Digunakan' : 'Belum digunakan'}
              </small>
            </span>
            <button
              type="button"
              aria-label={`Hapus ${asset.filename}`}
              disabled={busy || asset.used || selected.has(asset.id)}
              onClick={() => void remove(asset)}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
