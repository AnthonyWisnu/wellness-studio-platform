import type { MediaAsset, PublicClassType, SiteItem, SitePageKey, SiteSection } from '../../../shared/api'
import { MembershipComparisonEditor } from '../package-benefits/MembershipComparisonEditor'
import { HeroSlidesEditor } from './HeroSlidesEditor'
import { SectionItemsEditor } from './SectionItemsEditor'
import { SiteMediaPicker } from './SiteMediaPicker'

type PackageOption = { id: string; duration_months: number; active: boolean }
type Props = {
  page: SitePageKey
  section: SiteSection
  media: MediaAsset[]
  classes: PublicClassType[]
  packages: PackageOption[]
  update: (next: SiteSection) => void
  onUploadedMedia: (asset: MediaAsset) => void
  show: (message: string) => void
}

const itemNames: Record<string, [string, string, string]> = {
  features: ['Judul Keunggulan', 'Penjelasan Singkat', 'Keterangan'],
  testimonials: ['Nama Member / Peserta', 'Kutipan Testimoni', 'Keterangan (misalnya: Member Pilates)'],
  faq: ['Pertanyaan', 'Jawaban', 'Keterangan'],
}

export function SectionFields({ page, section, media, classes, packages, update, onUploadedMedia, show }: Props) {
  function set<K extends keyof SiteSection>(key: K, value: SiteSection[K]) {
    update({ ...section, [key]: value })
  }

  function updateItem(index: number, key: keyof SiteItem, value: string | null) {
    set(
      'items',
      section.items.map((item, at) => (at === index ? { ...item, [key]: value } : item)),
    )
  }

  if (page === 'membership' && section.type === 'features') {
    return (
      <div className="site-section-fields">
        <MembershipComparisonEditor section={section} onChange={update} />
      </div>
    )
  }

  const names = itemNames[section.type]
  const showButtonConfig =
    section.type === 'hero' ||
    section.type === 'cta' ||
    (page === 'home' && (section.type === 'sessions' || section.type === 'packages'))

  const subPageBannerMediaId = page !== 'home' && section.type === 'hero' ? (section.items[0]?.mediaId ?? null) : null

  return (
    <div className="site-section-fields">
      <label>
        Judul bagian
        <input
          maxLength={160}
          placeholder="Judul yang tampil di bagian ini..."
          value={section.title}
          onChange={(event) => set('title', event.target.value)}
        />
      </label>
      <label>
        Deskripsi singkat
        <textarea
          rows={2}
          maxLength={1500}
          placeholder="Penjelasan pengantar di bawah judul..."
          value={section.body}
          onChange={(event) => set('body', event.target.value)}
        />
      </label>

      {showButtonConfig && (
        <div className="live-form-grid">
          <label>
            Teks tombol
            <input
              maxLength={80}
              placeholder={
                section.type === 'sessions'
                  ? 'Lihat Jadwal'
                  : section.type === 'packages'
                    ? 'Jelajahi Membership'
                    : 'Contoh: Lihat Jadwal Kelas'
              }
              value={section.label}
              onChange={(event) => set('label', event.target.value)}
            />
          </label>
          <label>
            Arah tujuan tombol
            <select value={section.link} onChange={(event) => set('link', event.target.value)}>
              <option value="">
                {section.type === 'sessions'
                  ? 'Bawaan (/jadwal)'
                  : section.type === 'packages'
                    ? 'Bawaan (/membership)'
                    : 'Tanpa tombol'}
              </option>
              <option value="/jadwal">Halaman Jadwal (/jadwal)</option>
              <option value="/membership">Halaman Paket (/membership)</option>
              <option value="/kontak">Halaman Kontak (/kontak)</option>
              <option value="/masuk">Halaman Masuk (/masuk)</option>
            </select>
          </label>
        </div>
      )}

      {section.type === 'hero' && page === 'home' && (
        <HeroSlidesEditor
          section={section}
          media={media}
          onUpdateItem={updateItem}
          onChangeItems={(items) => set('items', items)}
          onUploadedMedia={onUploadedMedia}
          show={show}
        />
      )}

      {section.type === 'hero' && page !== 'home' && (
        <SiteMediaPicker
          label="Foto Banner Halaman (Opsional)"
          value={subPageBannerMediaId}
          media={media}
          onChange={(id) =>
            set(
              'items',
              id ? [{ title: section.title || 'Banner', body: '', caption: '', mediaId: id }] : [],
            )
          }
          onUploaded={onUploadedMedia}
          show={show}
          emptyLabel="Menggunakan foto studio bawaan"
        />
      )}

      {section.type === 'sessions' && page === 'home' && (
        <fieldset>
          <legend>Jenis kelas yang ditonjolkan di Beranda</legend>
          <p>Kosongkan seluruh centang jika ingin menampilkan jadwal terdekat dari semua jenis kelas.</p>
          <div className="site-check-grid">
            {classes.map((item) => (
              <label className="live-checkbox" key={item.id}>
                <input
                  type="checkbox"
                  checked={section.featuredClassTypeIds.includes(item.id)}
                  onChange={(event) =>
                    set(
                      'featuredClassTypeIds',
                      event.target.checked
                        ? [...section.featuredClassTypeIds, item.id]
                        : section.featuredClassTypeIds.filter((id) => id !== item.id),
                    )
                  }
                />{' '}
                {item.title}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {section.type === 'sessions' && page === 'schedule' && (
        <p className="site-auto-note">
          Daftar sesi dan filter kategori pada halaman Jadwal ditarik otomatis dari menu Kelola Sesi dan Jenis Kelas aktif.
        </p>
      )}

      {section.type === 'packages' && (
        <fieldset>
          <legend>
            {page === 'home'
              ? 'Paket yang ditampilkan di Beranda'
              : 'Paket berlabel "Rekomendasi" di halaman Membership'}
          </legend>
          <p>
            {page === 'home'
              ? 'Kosongkan seluruh centang untuk menampilkan semua paket aktif secara otomatis.'
              : 'Centang satu atau lebih paket yang ingin diberi sorotan lencana Rekomendasi.'}
          </p>
          <div className="site-check-grid">
            {packages
              .filter((item) => item.active)
              .map((item) => (
                <label className="live-checkbox" key={item.id}>
                  <input
                    type="checkbox"
                    checked={section.featuredPackageOptionIds.includes(item.id)}
                    onChange={(event) =>
                      set(
                        'featuredPackageOptionIds',
                        event.target.checked
                          ? [...section.featuredPackageOptionIds, item.id]
                          : section.featuredPackageOptionIds.filter((id) => id !== item.id),
                      )
                    }
                  />{' '}
                  Paket {item.duration_months} bulan
                </label>
              ))}
          </div>
        </fieldset>
      )}

      {section.type === 'gallery' && (
        <p className="site-auto-note">
          Foto yang tampil di bagian ini mengikuti daftar Galeri Foto pada tab Identitas &amp; Galeri.
        </p>
      )}

      {section.type === 'contact' && (
        <p className="site-auto-note">
          Alamat, jam operasional, telepon, WhatsApp, media sosial, dan peta diambil otomatis dari tab Kontak, Peta &amp; Medsos.
        </p>
      )}

      {names && (
        <SectionItemsEditor
          section={section}
          names={names}
          media={media}
          onUpdateItem={updateItem}
          onChangeItems={(items) => set('items', items)}
          onUploadedMedia={onUploadedMedia}
          show={show}
        />
      )}
    </div>
  )
}
