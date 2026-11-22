import { useState } from 'react'
import { ExternalLink, MapPin, Plus, Trash2, Wand2 } from 'lucide-react'
import type { SiteDocument } from '../../../shared/api'

type Props = {
  document: SiteDocument
  setContact: <K extends keyof SiteDocument['contact']>(key: K, value: SiteDocument['contact'][K]) => void
  change: (update: (document: SiteDocument) => void) => void
}

const SOCIAL_PRESETS = [
  { label: 'Instagram', placeholder: 'https://instagram.com/namastudio' },
  { label: 'TikTok', placeholder: 'https://tiktok.com/@namastudio' },
  { label: 'YouTube', placeholder: 'https://youtube.com/@namastudio' },
  { label: 'Facebook', placeholder: 'https://facebook.com/namastudio' },
] as const

function extractGoogleMapsEmbedSrc(raw: string): { value: string; extracted: boolean } {
  const trimmed = raw.trim()
  if (trimmed.toLowerCase().includes('<iframe')) {
    const match = trimmed.match(/src=["']([^"']+)["']/i)
    if (match?.[1]) {
      return { value: match[1].trim(), extracted: true }
    }
  }
  return { value: raw, extracted: false }
}

function normalizeWhatsappDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('0')) return `62${digits.slice(1)}`
  return digits
}

function isEmbeddableGoogleMapsUrl(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' || parsed.port || parsed.username || parsed.password) return false
    if (parsed.hostname === 'www.google.com' && /^\/maps\/embed(?:\/|$)/.test(parsed.pathname)) return true
    if (
      parsed.hostname === 'maps.google.com' &&
      parsed.pathname === '/maps' &&
      parsed.searchParams.get('output') === 'embed' &&
      Boolean(parsed.searchParams.get('q'))
    ) {
      return true
    }
    return false
  } catch {
    return false
  }
}

export function SiteContactForm({ document, setContact, change }: Props) {
  const [mapNotice, setMapNotice] = useState('')
  const waDigits = normalizeWhatsappDigits(document.contact.whatsapp)
  const needsWaFormat = Boolean(document.contact.whatsapp.trim() && document.contact.whatsapp.trim() !== waDigits)
  const mapPreviewValid = isEmbeddableGoogleMapsUrl(document.contact.mapEmbedUrl)

  function handleMapChange(rawValue: string) {
    const { value, extracted } = extractGoogleMapsEmbedSrc(rawValue)
    setContact('mapEmbedUrl', value)
    if (extracted) {
      setMapNotice('URL peta berhasil diambil otomatis dari kode iframe Google Maps.')
    } else {
      setMapNotice('')
    }
  }

  function addSocialPreset(label: string, urlPrefix: string) {
    if (document.contact.socialLinks.length >= 8) return
    change((doc) => {
      doc.contact.socialLinks.push({ label, url: urlPrefix })
    })
  }

  return (
    <div className="site-profile-layout">
      <div className="panel live-form site-card-block">
        <div className="site-block-heading">
          <h3>Kontak &amp; Jam Operasional</h3>
          <p>Ditampilkan pada halaman Kontak agar calon member mudah menghubungi studio.</p>
        </div>
        <div className="live-form-grid">
          <label>
            Nomor Telepon Studio
            <input
              maxLength={30}
              placeholder="Contoh: +62 361 123 4567"
              value={document.contact.phone}
              onChange={(event) => setContact('phone', event.target.value)}
            />
          </label>
          <label>
            Nomor WhatsApp (awali 62)
            <input
              maxLength={20}
              placeholder="Contoh: 6281234567890"
              value={document.contact.whatsapp}
              onChange={(event) => setContact('whatsapp', event.target.value)}
            />
          </label>
        </div>

        {(needsWaFormat || waDigits) && (
          <div className="site-inline-helper">
            {needsWaFormat ? (
              <>
                <span>Format WhatsApp sebaiknya angka saja diawali 62 (contoh: <code>{waDigits}</code>).</span>
                <button
                  type="button"
                  className="button button-text"
                  onClick={() => setContact('whatsapp', waDigits)}
                >
                  <Wand2 size={14} /> Rapikan otomatis
                </button>
              </>
            ) : (
              <>
                <span>Tautan tombol WhatsApp aktif: <code>https://wa.me/{waDigits}</code></span>
                <a
                  className="button button-text"
                  href={`https://wa.me/${waDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink size={14} /> Uji tautan
                </a>
              </>
            )}
          </div>
        )}

        <label>
          Email Resmi Studio
          <input
            type="email"
            maxLength={254}
            placeholder="halo@namastudio.id"
            value={document.contact.email}
            onChange={(event) => setContact('email', event.target.value)}
          />
        </label>
        <label>
          Jam Operasional
          <textarea
            rows={2}
            maxLength={500}
            placeholder="Contoh: Senin - Minggu, 06:30 - 20:30 WITA"
            value={document.contact.hours}
            onChange={(event) => setContact('hours', event.target.value)}
          />
        </label>
      </div>

      <div className="panel live-form site-card-block">
        <div className="site-block-heading">
          <h3>Peta Lokasi Google Maps</h3>
          <p>
            Buka lokasi studio di Google Maps, pilih <strong>Bagikan</strong> lalu <strong>Sematkan peta</strong>, kemudian tempel langsung kode <code>&lt;iframe&gt;</code> atau URL <code>src</code> ke kolom di bawah.
          </p>
        </div>
        <label>
          Kode Sematan atau URL Google Maps
          <input
            type="text"
            placeholder="Tempel kode <iframe ...> dari Google Maps atau URL https://www.google.com/maps/embed?..."
            value={document.contact.mapEmbedUrl}
            onChange={(event) => handleMapChange(event.target.value)}
          />
        </label>
        {mapNotice && <p className="site-map-success">{mapNotice}</p>}
        {document.contact.mapEmbedUrl.trim() && !mapPreviewValid && (
          <p className="site-map-warning">
            URL belum berbentuk sematan Google Maps (harus diawali <code>https://www.google.com/maps/embed</code>).
          </p>
        )}
        {mapPreviewValid && (
          <div className="site-map-preview">
            <div className="site-map-preview-label">
              <MapPin size={14} /> Pratinjau Peta Lokasi
            </div>
            <iframe
              title="Pratinjau Peta Lokasi Studio"
              src={document.contact.mapEmbedUrl}
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            />
          </div>
        )}
      </div>

      <div className="panel live-form site-card-block">
        <div className="site-block-heading">
          <h3>Media Sosial &amp; Footer</h3>
          <p>Tambahkan akun media sosial resmi dan kalimat penutup singkat di bagian bawah situs.</p>
        </div>

        <div className="site-social-presets">
          <span>Tambah cepat:</span>
          {SOCIAL_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="button button-outline"
              disabled={document.contact.socialLinks.length >= 8}
              onClick={() => addSocialPreset(preset.label, preset.placeholder)}
            >
              <Plus size={14} /> {preset.label}
            </button>
          ))}
          <button
            type="button"
            className="button button-text"
            disabled={document.contact.socialLinks.length >= 8}
            onClick={() => addSocialPreset('', '')}
          >
            + Tautan lain
          </button>
        </div>

        {document.contact.socialLinks.length === 0 ? (
          <div className="site-empty-box">Belum ada tautan media sosial. Klik tombol tambah cepat di atas.</div>
        ) : (
          <div className="site-social-list">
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
                  placeholder="https://instagram.com/..."
                  value={link.url}
                  onChange={(event) =>
                    change((doc) => {
                      doc.contact.socialLinks[index].url = event.target.value
                    })
                  }
                />
                <button
                  className="button button-danger"
                  type="button"
                  aria-label={`Hapus tautan ${link.label || index + 1}`}
                  onClick={() =>
                    change((doc) => {
                      doc.contact.socialLinks.splice(index, 1)
                    })
                  }
                >
                  <Trash2 size={15} /> Hapus
                </button>
              </div>
            ))}
          </div>
        )}

        <label>
          Tagline Footer
          <textarea
            rows={2}
            maxLength={300}
            placeholder="Kalimat singkat yang tampil di bagian bawah setiap halaman..."
            value={document.footer.tagline}
            onChange={(event) =>
              change((doc) => {
                doc.footer.tagline = event.target.value
              })
            }
          />
        </label>
      </div>
    </div>
  )
}
