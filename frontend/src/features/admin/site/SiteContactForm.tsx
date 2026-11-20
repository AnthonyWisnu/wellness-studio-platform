import type { SiteDocument } from '../../../shared/api'

type Props = {
  document: SiteDocument
  setContact: <K extends keyof SiteDocument['contact']>(key: K, value: SiteDocument['contact'][K]) => void
  change: (update: (document: SiteDocument) => void) => void
}

export function SiteContactForm({ document, setContact, change }: Props) {
  return (
    <div className="panel live-form">
      <h3>Kontak dan footer</h3>
      <div className="live-form-grid">
        <label>
          Telepon
          <input
            maxLength={30}
            value={document.contact.phone}
            onChange={(event) => setContact('phone', event.target.value)}
          />
        </label>
        <label>
          WhatsApp (angka, awali 62)
          <input
            maxLength={20}
            value={document.contact.whatsapp}
            onChange={(event) => setContact('whatsapp', event.target.value)}
          />
        </label>
      </div>
      <label>
        Email
        <input
          type="email"
          maxLength={254}
          value={document.contact.email}
          onChange={(event) => setContact('email', event.target.value)}
        />
      </label>
      <label>
        Jam operasional
        <textarea
          rows={2}
          maxLength={500}
          value={document.contact.hours}
          onChange={(event) => setContact('hours', event.target.value)}
        />
      </label>
      <label>
        URL sematan Google Maps
        <input
          type="url"
          placeholder="https://www.google.com/maps/embed?..."
          value={document.contact.mapEmbedUrl}
          onChange={(event) => setContact('mapEmbedUrl', event.target.value)}
        />
      </label>
      <p>Di Google Maps pilih Bagikan → Sematkan peta, lalu salin hanya URL pada atribut src.</p>
      <fieldset>
        <legend>Media sosial</legend>
        {document.contact.socialLinks.map((link, index) => (
          <div className="site-social-row" key={index}>
            <input
              aria-label="Nama media sosial"
              maxLength={40}
              placeholder="Instagram"
              value={link.label}
              onChange={(event) =>
                change((doc) => {
                  doc.contact.socialLinks[index].label = event.target.value
                })
              }
            />
            <input
              aria-label="URL media sosial"
              type="url"
              placeholder="https://..."
              value={link.url}
              onChange={(event) =>
                change((doc) => {
                  doc.contact.socialLinks[index].url = event.target.value
                })
              }
            />
            <button
              className="button button-text live-danger"
              type="button"
              onClick={() =>
                change((doc) => {
                  doc.contact.socialLinks.splice(index, 1)
                })
              }
            >
              Hapus
            </button>
          </div>
        ))}
        <button
          className="button button-outline"
          type="button"
          disabled={document.contact.socialLinks.length >= 8}
          onClick={() =>
            change((doc) => {
              doc.contact.socialLinks.push({ label: '', url: '' })
            })
          }
        >
          Tambah tautan
        </button>
      </fieldset>
      <label>
        Tagline footer
        <textarea
          rows={2}
          maxLength={300}
          value={document.footer.tagline}
          onChange={(event) =>
            change((doc) => {
              doc.footer.tagline = event.target.value
            })
          }
        />
      </label>
    </div>
  )
}
