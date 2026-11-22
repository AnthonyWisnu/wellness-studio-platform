import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { ImagePlus, Trash2, UploadCloud } from 'lucide-react'
import { api, type MediaAsset, type SiteDocument } from '../../../shared/api'
import { errorMessage } from '../../../shared/errors'
import { useConfirm } from '../../../shared/confirm-context'
import { uploadCmsImage } from './media-upload'

type Props = {
  media: MediaAsset[]
  setMedia: (next: MediaAsset[]) => void
  document: SiteDocument
  show: (message: string) => void
}

export function MediaManager({ media, setMedia, document, show }: Props) {
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  async function processFiles(files: File[]) {
    if (!files.length) return
    setBusy(true)
    const uploaded: MediaAsset[] = []
    try {
      for (const file of files) {
        const asset = await uploadCmsImage(file)
        uploaded.push(asset)
      }
      if (uploaded.length) {
        setMedia([...uploaded, ...media])
        show(
          uploaded.length === 1
            ? `Foto "${uploaded[0].filename}" berhasil diunggah ke pustaka.`
            : `${uploaded.length} foto berhasil diunggah ke pustaka.`,
        )
      }
    } catch (error) {
      if (uploaded.length) setMedia([...uploaded, ...media])
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function handleFileInput(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    await processFiles(files)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    if (busy) return
    const files = Array.from(event.dataTransfer.files).filter((file) =>
      ['image/jpeg', 'image/png', 'image/webp'].includes(file.type),
    )
    if (!files.length) {
      show('Gunakan berkas gambar berformat JPG, PNG, atau WebP.')
      return
    }
    void processFiles(files)
  }

  async function remove(asset: MediaAsset) {
    if (
      !(await confirm({
        title: 'Hapus foto dari pustaka?',
        description: `${asset.filename} akan dihapus permanen dari pustaka media studio.`,
        confirmLabel: 'Hapus foto',
        tone: 'danger',
      }))
    )
      return
    setBusy(true)
    try {
      await api(`/admin/media/${asset.id}`, { method: 'DELETE' })
      setMedia(media.filter((item) => item.id !== asset.id))
      show('Foto berhasil dihapus.')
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
    <section className="panel live-form site-card-block">
      <div className="site-block-heading">
        <h3>Pustaka Foto Studio</h3>
        <p>
          Format JPG, PNG, atau WebP maksimal 5 MB per berkas. Gambar berukuran besar otomatis dioptimalkan ke WebP agar halaman publik tetap cepat.
        </p>
      </div>

      <div
        className={`site-upload-dropzone${dragging ? ' is-dragging' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <UploadCloud size={26} aria-hidden="true" />
        <strong>{busy ? 'Mengoptimalkan dan mengunggah foto...' : 'Tarik foto ke sini atau klik tombol untuk memilih'}</strong>
        <span>Mendukung unggah beberapa foto sekaligus (JPG, PNG, WebP)</span>
        <button
          type="button"
          className="button button-create"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlus size={16} /> Pilih gambar
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          style={{ display: 'none' }}
          onChange={(event) => void handleFileInput(event)}
        />
      </div>

      {media.length === 0 ? (
        <div className="site-empty-box">Belum ada foto di pustaka media studio.</div>
      ) : (
        <div className="site-media-grid">
          {media.map((asset) => {
            const inUse = asset.used || selected.has(asset.id)
            return (
              <div className="site-media-card" key={asset.id}>
                <div className="site-media-card-thumb">
                  <img src={asset.url} alt={asset.filename} loading="lazy" />
                  <span className={`site-media-status ${inUse ? 'is-used' : 'is-free'}`}>
                    {inUse ? 'Dipakai di situs' : 'Belum dipakai'}
                  </span>
                </div>
                <div className="site-media-card-foot">
                  <div className="site-media-card-info">
                    <strong title={asset.filename}>{asset.filename}</strong>
                    <small>{Math.max(1, Math.round(asset.byteSize / 1024))} KB</small>
                  </div>
                  <button
                    type="button"
                    className="site-icon-mini is-danger"
                    aria-label={`Hapus ${asset.filename}`}
                    title={inUse ? 'Lepas gambar dari draf & situs sebelum menghapus' : `Hapus ${asset.filename}`}
                    disabled={busy || inUse}
                    onClick={() => void remove(asset)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
