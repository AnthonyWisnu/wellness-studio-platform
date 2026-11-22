import { useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, ExternalLink, Eye, EyeOff } from 'lucide-react'
import type { MediaAsset, PublicClassType, SiteDocument, SitePageKey, SiteSection, SiteSectionType } from '../../../shared/api'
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
  onUploadedMedia: (asset: MediaAsset) => void
  show: (message: string) => void
}

const PAGE_PUBLIC_PATHS: Record<SitePageKey, string> = {
  home: '/',
  schedule: '/jadwal',
  membership: '/membership',
  contact: '/kontak',
}

const SECTION_HINTS: Record<SiteSectionType, string> = {
  hero: 'Bagian pembuka paling atas halaman (judul besar, banner slide, dan tombol utama).',
  features: 'Daftar keunggulan atau nilai utama studio Anda.',
  sessions: 'Menampilkan jadwal kelas mendatang secara otomatis dari data jadwal aktif.',
  packages: 'Menampilkan pilihan paket membership aktif beserta harga dari katalog.',
  gallery: 'Menampilkan foto-foto yang Anda pilih pada tab Identitas & Galeri.',
  testimonials: 'Kutipan pengalaman nyata dari member atau peserta kelas.',
  faq: 'Daftar pertanyaan yang sering diajukan pengunjung.',
  cta: 'Blok ajakan bertindak (misalnya ajakan lihat jadwal atau daftar akun).',
  contact: 'Menampilkan alamat, WhatsApp, jam buka, dan peta dari tab Kontak.',
}

function sectionSummaryMeta(page: SitePageKey, section: SiteSection, galleryCount: number): string {
  if (section.type === 'hero') {
    if (page !== 'home') {
      return section.items[0]?.mediaId ? 'Foto banner khusus aktif' : 'Memakai foto studio bawaan'
    }
    return section.items.length ? `${section.items.length} slide banner` : 'Memakai foto utama bawaan'
  }
  if (section.type === 'gallery') return `${galleryCount} foto galeri`
  if (page === 'membership' && section.type === 'features') {
    const memberCount = section.items.filter((i) => !i.caption || i.caption === 'member').length
    const singleCount = section.items.filter((i) => i.caption === 'single').length
    return singleCount > 0
      ? `${singleCount} poin satuan · ${memberCount} manfaat member`
      : `${memberCount} manfaat member`
  }
  if (['features', 'testimonials', 'faq'].includes(section.type)) {
    return `${section.items.length} item`
  }
  return section.title ? section.title.slice(0, 60) : 'Otomatis dari data sistem'
}

function sectionDisplayTitle(page: SitePageKey, type: SiteSectionType): string {
  if (page === 'membership' && type === 'features') return 'Perbandingan & Manfaat'
  return siteSectionNames[type]
}

function sectionDisplayHint(page: SitePageKey, type: SiteSectionType): string {
  if (page === 'membership' && type === 'features') {
    return 'Mengatur kartu perbandingan Kelas Satuan vs Membership Studio beserta seluruh poin manfaatnya.'
  }
  if (page !== 'home' && type === 'hero') {
    return 'Judul besar, deskripsi pembuka, tombol opsional, dan foto banner khusus halaman ini.'
  }
  return SECTION_HINTS[type]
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
  onUploadedMedia,
  show,
}: Props) {
  const [expandedKey, setExpandedKey] = useState<string>('home:hero')
  const sections = document.pages[page]

  function handleSelectPage(nextPage: SitePageKey) {
    onSelectPage(nextPage)
    const first = document.pages[nextPage][0]
    setExpandedKey(first ? `${nextPage}:${first.type}` : '')
  }

  return (
    <div className="site-pages-wrap">
      <div className="site-pages-header">
        <div className="filter-list site-page-tabs" role="tablist" aria-label="Pilih halaman yang diedit">
          {(Object.keys(sitePageNames) as SitePageKey[]).map((key) => (
            <button
              type="button"
              role="tab"
              aria-selected={page === key}
              className={page === key ? 'selected' : ''}
              key={key}
              onClick={() => handleSelectPage(key)}
            >
              {sitePageNames[key]}
            </button>
          ))}
        </div>
        <a
          className="button button-outline"
          href={PAGE_PUBLIC_PATHS[page]}
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink size={15} /> Lihat halaman {sitePageNames[page]}
        </a>
      </div>

      <p className="site-pages-guide">
        Urutan kartu di bawah mengikuti urutan tampilan dari atas ke bawah pada halaman <strong>{sitePageNames[page]}</strong>. Data harga paket, kursi, dan jam kelas tetap otomatis mengikuti jadwal sistem.
      </p>

      <div className="site-sections-list">
        {sections.map((section, index) => {
          const itemKey = `${page}:${section.type}`
          const isOpen = expandedKey === itemKey
          const isEmpty =
            section.visible &&
            ((['features', 'testimonials', 'faq'].includes(section.type) &&
              !(page === 'membership' && section.type === 'features') &&
              !section.items.length) ||
              (section.type === 'gallery' && !document.profile.galleryMediaIds.length))
          const displayTitle = sectionDisplayTitle(page, section.type)
          const statusLabel = !section.visible
            ? 'Disembunyikan'
            : isEmpty
              ? 'Perlu diisi'
              : 'Ditampilkan'
          const statusTone = !section.visible ? 'is-hidden' : isEmpty ? 'is-warn' : 'is-shown'

          return (
            <div className={`panel site-section-card${!section.visible ? ' is-muted' : ''}`} key={section.type}>
              <div className="site-section-card-head">
                <button
                  type="button"
                  className="site-section-toggle-btn"
                  aria-expanded={isOpen}
                  onClick={() => setExpandedKey(isOpen ? '' : itemKey)}
                >
                  <div className="site-section-title-group">
                    <div className="site-section-title-row">
                      <strong>{displayTitle}</strong>
                      <span className={`site-section-pill ${statusTone}`}>{statusLabel}</span>
                    </div>
                    <small>{sectionDisplayHint(page, section.type)}</small>
                    <span className="site-section-meta-chip">
                      {sectionSummaryMeta(page, section, document.profile.galleryMediaIds.length)}
                    </span>
                  </div>
                </button>

                <div className="site-section-quick-controls">
                  <button
                    type="button"
                    className={`button ${section.visible ? 'button-outline' : 'button-text'}`}
                    title={section.visible ? 'Sembunyikan blok ini dari halaman' : 'Tampilkan blok ini di halaman'}
                    onClick={() => onChangeSection(index, { ...section, visible: !section.visible })}
                  >
                    {section.visible ? <Eye size={15} /> : <EyeOff size={15} />}
                    <span>{section.visible ? 'Tampil' : 'Sembunyi'}</span>
                  </button>
                  <button
                    type="button"
                    className="button button-text site-move-btn"
                    aria-label={`Naikkan ${siteSectionNames[section.type]}`}
                    title="Geser ke atas"
                    disabled={index === 0}
                    onClick={() => onMoveSection(index, -1)}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    className="button button-text site-move-btn"
                    aria-label={`Turunkan ${siteSectionNames[section.type]}`}
                    title="Geser ke bawah"
                    disabled={index === sections.length - 1}
                    onClick={() => onMoveSection(index, 1)}
                  >
                    <ArrowDown size={15} />
                  </button>
                  <button
                    type="button"
                    className={`button ${isOpen ? 'button-primary' : 'button-outline'}`}
                    onClick={() => setExpandedKey(isOpen ? '' : itemKey)}
                  >
                    {isOpen ? (
                      <>
                        <ChevronUp size={15} /> Tutup
                      </>
                    ) : (
                      <>
                        <ChevronDown size={15} /> Edit Isi
                      </>
                    )}
                  </button>
                </div>
              </div>

              {isOpen && (
                <SectionFields
                  page={page}
                  section={section}
                  media={media}
                  classes={classes}
                  packages={packages}
                  update={(next) => onChangeSection(index, next)}
                  onUploadedMedia={onUploadedMedia}
                  show={show}
                />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
