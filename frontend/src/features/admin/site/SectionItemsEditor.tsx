import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import type { MediaAsset, SiteItem, SiteSection } from '../../../shared/api'
import { siteSectionNames } from '../../../shared/types/site'
import { SiteMediaPicker } from './SiteMediaPicker'

type Props = {
  section: SiteSection
  names: [string, string, string]
  media: MediaAsset[]
  onUpdateItem: (index: number, key: keyof SiteItem, value: string | null) => void
  onChangeItems: (items: SiteItem[]) => void
  onUploadedMedia: (asset: MediaAsset) => void
  show: (message: string) => void
}

export function SectionItemsEditor({
  section,
  names,
  media,
  onUpdateItem,
  onChangeItems,
  onUploadedMedia,
  show,
}: Props) {
  function swap(a: number, b: number) {
    const next = [...section.items]
    const temp = next[a]
    next[a] = next[b]
    next[b] = temp
    onChangeItems(next)
  }

  return (
    <fieldset>
      <legend>
        Daftar {siteSectionNames[section.type]} ({section.items.length}/12)
      </legend>
      {section.items.length === 0 && (
        <div className="site-empty-box">
          Belum ada item {siteSectionNames[section.type].toLowerCase()}. Klik tombol tambah di bawah untuk mulai mengisi.
        </div>
      )}
      {section.items.map((item, index) => (
        <div className="site-item" key={index}>
          <div className="site-item-head">
            <strong>
              {siteSectionNames[section.type]} #{index + 1}
            </strong>
            <div className="site-item-head-actions">
              <button
                type="button"
                className="button button-text site-move-btn"
                aria-label={`Geser item ${index + 1} ke atas`}
                disabled={index === 0}
                onClick={() => swap(index - 1, index)}
              >
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                className="button button-text site-move-btn"
                aria-label={`Geser item ${index + 1} ke bawah`}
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
            {names[0]}
            <input
              maxLength={160}
              value={item.title}
              onChange={(event) => onUpdateItem(index, 'title', event.target.value)}
            />
          </label>
          <label>
            {names[1]}
            <textarea
              rows={2}
              maxLength={1000}
              value={item.body}
              onChange={(event) => onUpdateItem(index, 'body', event.target.value)}
            />
          </label>
          {section.type === 'testimonials' && (
            <>
              <label>
                {names[2]}
                <input
                  maxLength={120}
                  value={item.caption}
                  onChange={(event) => onUpdateItem(index, 'caption', event.target.value)}
                />
              </label>
              <SiteMediaPicker
                label="Foto Profil (Opsional)"
                value={item.mediaId}
                media={media}
                onChange={(id) => onUpdateItem(index, 'mediaId', id)}
                onUploaded={onUploadedMedia}
                show={show}
                emptyLabel="Tanpa foto profil"
              />
            </>
          )}
        </div>
      ))}
      <button
        className="button button-outline"
        type="button"
        disabled={section.items.length >= 12}
        onClick={() => onChangeItems([...section.items, { title: '', body: '', caption: '', mediaId: null }])}
      >
        <Plus size={15} /> Tambah {siteSectionNames[section.type]}
      </button>
    </fieldset>
  )
}
