import type { MediaAsset, SiteDocument } from '../../../shared/api'

type Props = {
  document: SiteDocument
  media: MediaAsset[]
  setProfile: <K extends keyof SiteDocument['profile']>(key: K, value: SiteDocument['profile'][K]) => void
}

export function SiteProfileForm({ document, media, setProfile }: Props) {
  return (
    <div className="panel live-form">
      <h3>Identitas studio</h3>
      <label>
        Nama studio
        <input
          required
          minLength={2}
          maxLength={120}
          value={document.profile.name}
          onChange={(event) => setProfile('name', event.target.value)}
        />
      </label>
      <label>
        Deskripsi studio
        <textarea
          rows={4}
          maxLength={3000}
          value={document.profile.description}
          onChange={(event) => setProfile('description', event.target.value)}
        />
      </label>
      <label>
        Alamat
        <textarea
          rows={2}
          maxLength={500}
          value={document.profile.address}
          onChange={(event) => setProfile('address', event.target.value)}
        />
      </label>
      <div className="live-form-grid">
        {(
          [
            ['logoMediaId', 'Logo', 'studio-profile-logo'],
            ['heroMediaId', 'Foto utama', 'studio-profile-hero'],
          ] as const
        ).map(([key, label, selectId]) => (
          <label key={key} htmlFor={selectId}>
            {label}
            <select
              id={selectId}
              aria-label={label}
              value={document.profile[key] ?? ''}
              onChange={(event) => setProfile(key, event.target.value || null)}
            >
              <option value="">Tanpa gambar</option>
              {media.map((asset) => (
                <option value={asset.id} key={asset.id}>
                  {asset.filename}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <fieldset>
        <legend>Galeri foto (maksimal 12)</legend>
        {media.map((asset) => (
          <label className="live-checkbox" key={asset.id}>
            <input
              type="checkbox"
              checked={document.profile.galleryMediaIds.includes(asset.id)}
              onChange={(event) =>
                setProfile(
                  'galleryMediaIds',
                  event.target.checked
                    ? [...document.profile.galleryMediaIds, asset.id]
                    : document.profile.galleryMediaIds.filter((id) => id !== asset.id),
                )
              }
            />{' '}
            {asset.filename}
          </label>
        ))}
      </fieldset>
    </div>
  )
}
