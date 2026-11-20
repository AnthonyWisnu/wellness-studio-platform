import type { MediaAsset, PublicClassType, SiteDocument, SitePageKey, SiteSection } from '../../../shared/api'
import { sitePageNames, siteSectionNames } from '../../../shared/types/site'
import { SectionFields } from './SectionFields'
import type { PackageOption } from './useSiteEditor'

type Props = {
  document: SiteDocument
  page: SitePageKey
  media: MediaAsset[]
  classes: PublicClassType[]
  packages: PackageOption[]
  onSelectPage: (page: SitePageKey) => void
  onChangeSection: (index: number, section: SiteSection) => void
  onMoveSection: (index: number, offset: number) => void
}

export function SitePagesTab({
  document,
  page,
  media,
  classes,
  packages,
  onSelectPage,
  onChangeSection,
  onMoveSection,
}: Props) {
  return (
    <>
      <div className="filter-list site-page-tabs">
        {(Object.keys(sitePageNames) as SitePageKey[]).map((key) => (
          <button
            type="button"
            className={page === key ? 'selected' : ''}
            key={key}
            onClick={() => onSelectPage(key)}
          >
            {sitePageNames[key]}
          </button>
        ))}
      </div>
      <p>
        Urutan di bawah mengikuti urutan bagian pada halaman. Data harga, kursi, dan jadwal tetap berasal dari sistem.
      </p>
      {document.pages[page].map((section, index) => (
        <details className="panel site-section-panel" key={section.type}>
          <summary>
            <strong>{siteSectionNames[section.type]}</strong>
            <span>
              {!section.visible
                ? 'Disembunyikan'
                : (['features', 'testimonials', 'faq'].includes(section.type) && !section.items.length) ||
                    (section.type === 'gallery' && !document.profile.galleryMediaIds.length)
                  ? 'Menunggu isi'
                  : 'Ditampilkan'}
            </span>
          </summary>
          <div className="site-section-actions">
            <label className="live-checkbox">
              <input
                type="checkbox"
                checked={section.visible}
                onChange={(event) => onChangeSection(index, { ...section, visible: event.target.checked })}
              />{' '}
              Tampilkan bagian
            </label>
            <button
              type="button"
              className="button button-outline"
              disabled={index === 0}
              onClick={() => onMoveSection(index, -1)}
            >
              Naik
            </button>
            <button
              type="button"
              className="button button-outline"
              disabled={index === document.pages[page].length - 1}
              onClick={() => onMoveSection(index, 1)}
            >
              Turun
            </button>
          </div>
          <SectionFields
            section={section}
            media={media}
            classes={classes}
            packages={packages}
            update={(next) => onChangeSection(index, next)}
          />
        </details>
      ))}
    </>
  )
}
