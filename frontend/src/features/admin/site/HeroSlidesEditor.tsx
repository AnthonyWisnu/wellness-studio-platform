import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import type { MediaAsset, SiteItem, SiteSection } from '../../../shared/api'
import { SiteMediaPicker } from './SiteMediaPicker'

type Props = {
  section: SiteSection
  media: MediaAsset[]
  onUpdateItem: (index: number, key: keyof SiteItem, value: string | null) => void
  onChangeItems: (items: SiteItem[]) => void
  onUploadedMedia: (asset: MediaAsset) => void
  show: (message: string) => void
}

export function HeroSlidesEditor({ section, media, onUpdateItem, onChangeItems, onUploadedMedia, show }: Props) {
  function swap(a: number, b: number) {
    const next = [...section.items]
    const temp = next[a]
    next[a] = next[b]
    next[b] = temp
    onChangeItems(next)
  }

  return (
    <fieldset>
      <legend>Slide Banner Carousel ({section.items.length}/8)</legend>
      <p>
        Tambahkan slide jika ingin menampilkan beberapa foto latar dengan teks dan tombol berbeda di beranda. Jika dikosongkan, beranda otomatis memutar foto galeri studio.
      </p>
      {section.items.map((slide, index) => (
        <div className="site-item" key={index}>
          <div className="site-item-head">
            <strong>Slide #{index + 1}</strong>
            <div className="site-item-head-actions">
              <button
                type="button"
                className="button button-text site-move-btn"
                aria-label={`Geser Slide ${index + 1} ke atas`}
                title="Geser ke atas"
                disabled={index === 0}
                onClick={() => swap(index - 1, index)}
              >
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                className="button button-text site-move-btn"
                aria-label={`Geser Slide ${index + 1} ke bawah`}
                title="Geser ke bawah"
                disabled={index === section.items.length - 1}
                onClick={() => swap(index + 1, index)}
              >
                <ArrowDown size={14} />
              </button>
              <button
                className="button button-danger"
                type="button"
                onClick={() => onChangeItems(section.items.filter((_, at) => at !== index))}
              >
                <Trash2 size={14} /> Hapus
              </button>
            </div>
          </div>

          <label>
            Judul Slide
            <input
              maxLength={160}
              placeholder="Contoh: Temukan ruang untuk kembali seimbang."
              value={slide.title}
              onChange={(event) => onUpdateItem(index, 'title', event.target.value)}
            />
          </label>
          <label>
            Deskripsi / Subjudul Slide
            <textarea
              rows={2}
              maxLength={1000}
              placeholder="Deskripsi singkat yang tampil di bawah judul..."
              value={slide.body}
              onChange={(event) => onUpdateItem(index, 'body', event.target.value)}
            />
          </label>
          <div className="live-form-grid">
            <label>
              Teks Tombol
              <input
                maxLength={80}
                placeholder="Contoh: Jelajahi Kelas"
                value={slide.caption}
                onChange={(event) => onUpdateItem(index, 'caption', event.target.value)}
              />
            </label>
            <label>
              Tujuan Tombol
              <select
                value={slide.link ?? ''}
                onChange={(event) => onUpdateItem(index, 'link' as keyof SiteItem, event.target.value)}
              >
                <option value="">Ikuti tombol utama ({section.link || 'Tanpa tombol'})</option>
                <option value="/jadwal">Jadwal (/jadwal)</option>
                <option value="/membership">Paket (/membership)</option>
                <option value="/kontak">Kontak (/kontak)</option>
                <option value="/masuk">Masuk (/masuk)</option>
              </select>
            </label>
          </div>
          <SiteMediaPicker
            label="Foto Latar Slide"
            value={slide.mediaId}
            media={media}
            onChange={(id) => onUpdateItem(index, 'mediaId', id)}
            onUploaded={onUploadedMedia}
            show={show}
            emptyLabel="Menggunakan Foto Utama bawaan"
          />
        </div>
      ))}
      <button
        className="button button-outline"
        type="button"
        disabled={section.items.length >= 8}
        onClick={() =>
          onChangeItems([
            ...section.items,
            {
              title: '',
              body: '',
              caption: section.label || 'Jelajahi kelas',
              link: section.link || '/jadwal',
              mediaId: null,
            },
          ])
        }
      >
        <Plus size={15} /> Tambah Slide Banner ({section.items.length}/8)
      </button>
    </fieldset>
  )
}
