import { useRef, useState, type ChangeEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, Image as ImageIcon, ImagePlus, Plus, Trash2, X } from 'lucide-react'
import type { MediaAsset } from '../../../shared/api'
import { errorMessage } from '../../../shared/errors'
import { uploadCmsImage } from './media-upload'

type PickerProps = {
  label: string
  hint?: string
  value: string | null
  media: MediaAsset[]
  onChange: (mediaId: string | null) => void
  onUploaded: (asset: MediaAsset) => void
  show: (message: string) => void
  emptyLabel?: string
  darkPreview?: boolean
}

export function SiteMediaPicker({
  label,
  hint,
  value,
  media,
  onChange,
  onUploaded,
  show,
  emptyLabel = 'Belum ada gambar dipilih',
  darkPreview = false,
}: PickerProps) {
  const [open, setOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const current = media.find((item) => item.id === value) ?? null

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const asset = await uploadCmsImage(file)
      onUploaded(asset)
      onChange(asset.id)
      setOpen(false)
      show(`Gambar "${asset.filename}" berhasil diunggah dan langsung dipilih.`)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setUploading(false)
      event.target.value = ''
    }
  }

  return (
    <div className="site-media-picker">
      <div className="site-media-picker-head">
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </div>

      <div className="site-media-picker-card">
        <div className={`site-media-picker-thumb${darkPreview ? ' is-dark' : ''}`}>
          {current ? (
            <img src={current.url} alt={current.filename} />
          ) : (
            <ImageIcon size={22} aria-hidden="true" />
          )}
        </div>
        <div className="site-media-picker-meta">
          <strong>{current ? current.filename : emptyLabel}</strong>
          <small>
            {current
              ? `${Math.max(1, Math.round(current.byteSize / 1024))} KB`
              : 'Pilih foto dari pustaka atau unggah foto baru'}
          </small>
        </div>
        <div className="site-media-picker-actions">
          <button
            type="button"
            className="button button-outline"
            onClick={() => setOpen((prev) => !prev)}
          >
            {open ? 'Tutup Pilihan' : current ? 'Ganti Foto' : 'Pilih Foto'}
          </button>
          <button
            type="button"
            className="button button-text"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus size={15} /> {uploading ? 'Mengunggah...' : 'Unggah'}
          </button>
          {current && (
            <button
              type="button"
              className="button button-text"
              aria-label={`Lepas ${label}`}
              title={`Lepas ${label}`}
              onClick={() => onChange(null)}
            >
              <X size={15} />
            </button>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          style={{ display: 'none' }}
          onChange={(event) => void handleUpload(event)}
        />
      </div>

      {open && (
        <div className="site-media-picker-tray">
          <div className="site-media-picker-tray-head">
            <span>Klik gambar yang ingin dipakai ({media.length} tersedia)</span>
            <button type="button" className="button button-text" onClick={() => setOpen(false)}>
              Selesai
            </button>
          </div>
          {media.length === 0 ? (
            <p className="site-empty-hint">
              Pustaka foto masih kosong. Klik tombol <strong>Unggah</strong> di atas untuk menambahkan foto pertama.
            </p>
          ) : (
            <div className="site-picker-grid">
              {media.map((asset) => {
                const active = asset.id === value
                return (
                  <button
                    type="button"
                    key={asset.id}
                    className={`site-picker-option${active ? ' is-selected' : ''}`}
                    onClick={() => {
                      onChange(asset.id)
                      setOpen(false)
                    }}
                  >
                    <div className={`site-picker-option-img${darkPreview ? ' is-dark' : ''}`}>
                      <img src={asset.url} alt={asset.filename} loading="lazy" />
                      {active && (
                        <span className="site-picker-badge" aria-label="Sedang dipilih">
                          <Check size={13} />
                        </span>
                      )}
                    </div>
                    <span className="site-picker-option-name">{asset.filename}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

type GalleryPickerProps = {
  selectedIds: string[]
  media: MediaAsset[]
  max?: number
  onChange: (ids: string[]) => void
  onUploaded: (asset: MediaAsset) => void
  show: (message: string) => void
}

export function SiteGalleryPicker({
  selectedIds,
  media,
  max = 12,
  onChange,
  onUploaded,
  show,
}: GalleryPickerProps) {
  const [uploading, setUploading] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const selectedAssets = selectedIds
    .map((id) => media.find((item) => item.id === id))
    .filter((item): item is MediaAsset => Boolean(item))
  const availableAssets = media.filter((item) => !selectedIds.includes(item.id))

  function move(index: number, offset: number) {
    const target = index + offset
    if (target < 0 || target >= selectedIds.length) return
    const next = [...selectedIds]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    onChange(next)
  }

  function remove(id: string) {
    onChange(selectedIds.filter((item) => item !== id))
  }

  function add(id: string) {
    if (selectedIds.includes(id)) return
    if (selectedIds.length >= max) {
      show(`Maksimal ${max} foto pada galeri studio.`)
      return
    }
    onChange([...selectedIds, id])
  }

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    if (!files.length) return
    const remaining = max - selectedIds.length
    if (remaining <= 0) {
      show(`Galeri sudah mencapai batas maksimal ${max} foto.`)
      event.target.value = ''
      return
    }
    setUploading(true)
    const addedIds: string[] = []
    try {
      for (const file of files.slice(0, remaining)) {
        const asset = await uploadCmsImage(file)
        onUploaded(asset)
        addedIds.push(asset.id)
      }
      if (addedIds.length) {
        onChange([...selectedIds, ...addedIds])
        show(`${addedIds.length} foto berhasil diunggah dan dimasukkan ke galeri.`)
      }
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setUploading(false)
      event.target.value = ''
    }
  }

  return (
    <div className="site-gallery-editor">
      <div className="site-gallery-header">
        <div>
          <strong>Galeri Foto Suasana Studio ({selectedIds.length}/{max})</strong>
          <small>Urutan foto di bawah menentukan urutan tampilan galeri di situs publik.</small>
        </div>
        <div className="site-gallery-header-actions">
          <button
            type="button"
            className="button button-outline"
            disabled={selectedIds.length >= max}
            onClick={() => setPickerOpen((prev) => !prev)}
          >
            <Plus size={15} /> {pickerOpen ? 'Tutup Pustaka' : 'Pilih dari Pustaka'}
          </button>
          <button
            type="button"
            className="button button-create"
            disabled={uploading || selectedIds.length >= max}
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus size={15} /> {uploading ? 'Mengunggah...' : 'Unggah Foto Baru'}
          </button>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            style={{ display: 'none' }}
            onChange={(event) => void handleUpload(event)}
          />
        </div>
      </div>

      {selectedAssets.length === 0 ? (
        <div className="site-empty-box">
          Belum ada foto dipilih untuk galeri. Pilih dari pustaka atau unggah foto suasana ruang latihan Anda.
        </div>
      ) : (
        <div className="site-gallery-selected-grid">
          {selectedAssets.map((asset, index) => (
            <div className="site-gallery-card" key={asset.id}>
              <div className="site-gallery-card-img">
                <img src={asset.url} alt={asset.filename} loading="lazy" />
                <span className="site-gallery-order">#{index + 1}</span>
              </div>
              <div className="site-gallery-card-foot">
                <span title={asset.filename}>{asset.filename}</span>
                <div className="site-gallery-card-btns">
                  <button
                    type="button"
                    className="site-icon-mini"
                    aria-label={`Geser ${asset.filename} ke kiri`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <button
                    type="button"
                    className="site-icon-mini"
                    aria-label={`Geser ${asset.filename} ke kanan`}
                    disabled={index === selectedAssets.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowRight size={14} />
                  </button>
                  <button
                    type="button"
                    className="site-icon-mini is-danger"
                    aria-label={`Keluarkan ${asset.filename} dari galeri`}
                    onClick={() => remove(asset.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {pickerOpen && (
        <div className="site-media-picker-tray">
          <div className="site-media-picker-tray-head">
            <span>Klik foto di bawah untuk menambahkan ke galeri ({availableAssets.length} foto belum dipilih)</span>
            <button type="button" className="button button-text" onClick={() => setPickerOpen(false)}>
              Tutup
            </button>
          </div>
          {availableAssets.length === 0 ? (
            <p className="site-empty-hint">
              Semua foto yang tersedia di pustaka sudah masuk ke galeri. Klik <strong>Unggah Foto Baru</strong> untuk menambah foto lain.
            </p>
          ) : (
            <div className="site-picker-grid">
              {availableAssets.map((asset) => (
                <button
                  type="button"
                  key={asset.id}
                  className="site-picker-option"
                  onClick={() => add(asset.id)}
                >
                  <div className="site-picker-option-img">
                    <img src={asset.url} alt={asset.filename} loading="lazy" />
                  </div>
                  <span className="site-picker-option-name">+ {asset.filename}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
