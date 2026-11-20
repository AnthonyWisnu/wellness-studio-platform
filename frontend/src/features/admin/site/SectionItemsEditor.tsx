import type { MediaAsset, SiteItem, SiteSection } from '../../../shared/api'
import { siteSectionNames } from '../../../shared/types/site'

type Props = {
  section: SiteSection
  names: [string, string, string]
  media: MediaAsset[]
  onUpdateItem: (index: number, key: keyof SiteItem, value: string | null) => void
  onChangeItems: (items: SiteItem[]) => void
}

export function SectionItemsEditor({ section, names, media, onUpdateItem, onChangeItems }: Props) {
  return (
    <fieldset>
      <legend>{siteSectionNames[section.type]}</legend>
      {section.items.map((item, index) => (
        <div className="site-item" key={index}>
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
              <label>
                Foto opsional
                <select
                  value={item.mediaId ?? ''}
                  onChange={(event) => onUpdateItem(index, 'mediaId', event.target.value || null)}
                >
                  <option value="">Tanpa foto</option>
                  {media.map((asset) => (
                    <option value={asset.id} key={asset.id}>
                      {asset.filename}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <button
            className="button button-text live-danger"
            type="button"
            onClick={() => onChangeItems(section.items.filter((_, at) => at !== index))}
          >
            Hapus item
          </button>
        </div>
      ))}
      <button
        className="button button-outline"
        type="button"
        disabled={section.items.length >= 12}
        onClick={() => onChangeItems([...section.items, { title: '', body: '', caption: '', mediaId: null }])}
      >
        Tambah item
      </button>
    </fieldset>
  )
}
