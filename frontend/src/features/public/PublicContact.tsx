import { ExternalLink, MapPin } from 'lucide-react'
import type { SiteSection } from '../../shared/api'
import type { SiteBlockContext } from './public-types'

export function PublicContact({ section, ctx }: { section: SiteSection; ctx: SiteBlockContext }) {
  const { contact, profile } = ctx.site
  return (
    <section className="zeira-section shell zeira-contact">
      <div className="zeira-section-heading">
        <div>
          <h2>{section.title}</h2>
          {section.body && !/contoh demonstrasi/i.test(section.body) && <p>{section.body}</p>}
        </div>
      </div>
      <div className={`zeira-contact-grid${contact.mapEmbedUrl ? '' : ' zeira-contact-no-map'}`}>
        <div className="zeira-contact-card">
          <MapPin size={23} />
          <h3>{profile.name}</h3>
          <p>{profile.address}</p>
          {contact.hours && <p className="zeira-contact-hours">{contact.hours}</p>}
          <div className="zeira-contact-links">
            {contact.phone && (
              <a href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`}>Telepon · {contact.phone}</a>
            )}
            {contact.whatsapp && (
              <a href={`https://wa.me/${contact.whatsapp}`} target="_blank" rel="noopener noreferrer">
                WhatsApp · {contact.whatsapp}
              </a>
            )}
            {contact.email && <a href={`mailto:${contact.email}`}>Email · {contact.email}</a>}
            {contact.socialLinks.map((link) => (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                {link.label} <ExternalLink size={13} />
              </a>
            ))}
          </div>
        </div>
        {contact.mapEmbedUrl ? (
          <>
            <iframe
              title={`Peta ${profile.name}`}
              src={contact.mapEmbedUrl}
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
              allowFullScreen
            />
            <a
              className="zeira-contact-map-link"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${profile.name}, ${profile.address}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              Buka lokasi di Google Maps <ExternalLink size={13} />
            </a>
          </>
        ) : null}
      </div>
    </section>
  )
}
