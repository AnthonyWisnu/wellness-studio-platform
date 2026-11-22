import { ArrowRight, CalendarDays, Compass, ShieldCheck } from 'lucide-react'
import type { SiteSection } from '../../shared/api'
import { siteMediaUrl } from '../../shared/types/site'
import type { SiteBlockContext } from './public-types'

export { PublicContact } from './PublicContact'

export function PublicFeatures({ section }: { section: SiteSection }) {
  if (!section.items.length) return null
  const icons = [Compass, CalendarDays, ShieldCheck]
  return (
    <section className="zeira-section shell zeira-features">
      <div className="zeira-section-heading">
        <div>
          <h2>{section.title}</h2>
          {section.body && <p>{section.body}</p>}
        </div>
      </div>
      <div className="zeira-feature-grid">
        {section.items.map((item, index) => {
          const Icon = icons[index % icons.length]
          const cleanCaption = item.caption && !/^\d+\s*\//.test(item.caption.trim()) ? item.caption : ''
          return (
            <article key={`${item.title}-${index}`}>
              <div className="zeira-feature-top">
                <Icon size={22} />
                {cleanCaption && <span>{cleanCaption}</span>}
              </div>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export function PublicTestimonials({ section }: { section: SiteSection }) {
  if (!section.items.length) return null
  return (
    <section className="zeira-section shell zeira-testimonials">
      <div className="zeira-testimonial-intro">
        <div>
          <h2>{section.title}</h2>
          {section.body && !/contoh fiktif/i.test(section.body) && <p>{section.body}</p>}
        </div>
      </div>
      <div className="zeira-testimonial-list">
        {section.items.map((item, index) => {
          const caption = item.caption && !/contoh|fiktif/i.test(item.caption) ? item.caption : 'Member Studio'
          return (
            <blockquote key={`${item.title}-${index}`}>
              <p>“{item.body}”</p>
              <footer>
                {item.mediaId && (
                  <img src={siteMediaUrl(item.mediaId)} alt="" loading="lazy" fetchPriority="low" decoding="async" />
                )}
                <span>
                  <strong>{item.title}</strong>
                  <small>{caption}</small>
                </span>
              </footer>
            </blockquote>
          )
        })}
      </div>
    </section>
  )
}

export function PublicGallery({ section, ctx }: { section: SiteSection; ctx: SiteBlockContext }) {
  const ids = ctx.site.profile.galleryMediaIds
  if (!ids.length) return null
  return (
    <section className="zeira-section shell zeira-gallery">
      <div className="zeira-section-heading">
        <div>
          <h2>{section.title}</h2>
          {section.body && !/visual ilustrasi/i.test(section.body) && <p>{section.body}</p>}
        </div>
      </div>
      <div className="zeira-gallery-grid" data-count={ids.length}>
        {ids.map((id, index) => (
          <img
            key={id}
            src={siteMediaUrl(id)}
            alt={`Foto studio ${index + 1}`}
            loading="lazy"
            fetchPriority="low"
            decoding="async"
          />
        ))}
      </div>
    </section>
  )
}

export function PublicFaq({ section }: { section: SiteSection }) {
  if (!section.items.length) return null
  return (
    <section className="zeira-section shell zeira-faq">
      <div className="zeira-section-heading">
        <div>
          <h2>{section.title}</h2>
          {section.body && <p>{section.body}</p>}
        </div>
      </div>
      <div className="zeira-faq-list">
        {section.items.map((item, index) => (
          <details key={`${item.title}-${index}`}>
            <summary>{item.title}</summary>
            <p>{item.body}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

export function PublicCta({ section, ctx }: { section: SiteSection; ctx: SiteBlockContext }) {
  return (
    <section className="zeira-section shell zeira-cta">
      <div className="zeira-cta-card">
        <div>
          <h2>{section.title}</h2>
          {section.body && <p>{section.body}</p>}
        </div>
        {section.label && section.link && (
          <button className="zeira-btn zeira-btn-ghost" onClick={() => ctx.go(section.link)}>
            {section.label} <ArrowRight size={16} />
          </button>
        )}
      </div>
    </section>
  )
}
