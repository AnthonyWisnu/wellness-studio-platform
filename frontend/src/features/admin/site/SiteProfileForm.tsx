import type { MediaAsset, SiteDocument } from '../../../shared/api'
import { SiteGalleryPicker, SiteMediaPicker } from './SiteMediaPicker'

type Props = {
  document: SiteDocument
  media: MediaAsset[]
  setProfile: <K extends keyof SiteDocument['profile']>(key: K, value: SiteDocument['profile'][K]) => void
  onUploadedMedia: (asset: MediaAsset) => void
  show: (message: string) => void
}

export function SiteProfileForm({ document, media, setProfile, onUploadedMedia, show }: Props) {
  return (
    <div className="site-profile-layout">
      <div className="panel live-form site-card-block">
        <div className="site-block-heading">
          <h3>Identitas Dasar Studio</h3>
          <p>Informasi utama ini muncul pada judul situs, navigasi atas, dan ringkasan studio.</p>
        </div>
        <label>
          Nama studio
          <input
            required
            minLength={2}
            maxLength={120}
            placeholder="Contoh: Tirta Rasa Wellness Bali"
            value={document.profile.name}
            onChange={(event) => setProfile('name', event.target.value)}
          />
        </label>
        <label>
          Deskripsi singkat studio
          <textarea
            rows={4}
            maxLength={3000}
            placeholder="Ceritakan konsep latihan, suasana ruang, dan layanan utama studio Anda..."
            value={document.profile.description}
            onChange={(event) => setProfile('description', event.target.value)}
          />
        </label>
        <label>
          Alamat lengkap studio
          <textarea
            rows={2}
            maxLength={500}
            placeholder="Contoh: Jl. Pantai Berawa No. 88, Badung, Bali"
            value={document.profile.address}
            onChange={(event) => setProfile('address', event.target.value)}
          />
        </label>
      </div>

      <div className="panel live-form site-card-block">
        <div className="site-block-heading">
          <h3>Logo &amp; Foto Utama</h3>
          <p>Pilih gambar secara visual dari pustaka atau unggah langsung tanpa perlu pindah tab.</p>
        </div>
        <div className="site-media-pickers-stack">
          <SiteMediaPicker
            label="Logo Studio"
            hint="Ditampilkan di bilah atas situs dan halaman login."
            value={document.profile.logoMediaId}
            media={media}
            onChange={(id) => setProfile('logoMediaId', id)}
            onUploaded={onUploadedMedia}
            show={show}
            emptyLabel="Belum ada logo dipilih"
          />
          <SiteMediaPicker
            label="Foto Utama (Hero Bawaan)"
            hint="Dipakai sebagai foto latar pembuka beranda jika slide banner belum diatur."
            value={document.profile.heroMediaId}
            media={media}
            onChange={(id) => setProfile('heroMediaId', id)}
            onUploaded={onUploadedMedia}
            show={show}
            emptyLabel="Belum ada foto utama dipilih"
          />
        </div>
      </div>

      <div className="panel live-form site-card-block">
        <SiteGalleryPicker
          selectedIds={document.profile.galleryMediaIds}
          media={media}
          onChange={(ids) => setProfile('galleryMediaIds', ids)}
          onUploaded={onUploadedMedia}
          show={show}
        />
      </div>
    </div>
  )
}
