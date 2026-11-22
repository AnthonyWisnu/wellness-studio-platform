import { useEffect, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import type { SiteSection } from '../../shared/api'
import { siteMediaUrl } from '../../shared/types/site'
import { StudioPicture } from '../../shared/components/StudioPicture'
import type { SiteBlockContext } from './public-types'

const DEFAULT_HERO_IMAGE = '/images/wellness-studio-hero.jpg'
const DEFAULT_HERO_ALT =
  'Paviliun utama studio wellness Bali berdinding kapur lengkung dan lantai kayu jati menghadap kebun tropis'

export function PublicHero({ section, ctx }: { section: SiteSection; ctx: SiteBlockContext }) {
  const [slideIndex, setSlideIndex] = useState(0)
  const { profile } = ctx.site

  const customSlides = section.items && section.items.length > 0 ? section.items : null
  const images = [profile.heroMediaId, ...profile.galleryMediaIds]
    .filter((id): id is string => Boolean(id))
    .map((id) => siteMediaUrl(id)!)
  const fallbackSlides = images.length ? images : [DEFAULT_HERO_IMAGE]

  const totalSlides = customSlides ? customSlides.length : fallbackSlides.length
  const currentSlide = totalSlides > 0 ? slideIndex % totalSlides : 0

  useEffect(() => {
    if (totalSlides <= 1) return
    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % totalSlides)
    }, 6000)
    return () => clearInterval(timer)
  }, [totalSlides])

  if (ctx.page !== 'home') {
    const subPageIndex = ctx.page === 'schedule' ? 0 : ctx.page === 'membership' ? 1 : 2
    const pageBannerMediaId = section.items?.[0]?.mediaId ?? null
    const bannerImage =
      (pageBannerMediaId ? siteMediaUrl(pageBannerMediaId) : null) ??
      fallbackSlides[subPageIndex % fallbackSlides.length] ??
      siteMediaUrl(profile.heroMediaId) ??
      DEFAULT_HERO_IMAGE
    const bannerTitle = section.title?.trim() || profile.name
    const bannerBody = section.body?.trim() || (ctx.page === 'schedule' ? profile.description : '')

    return (
      <div className="zeira-hero-band">
        <section className="zeira-schedule-hero shell">
          <StudioPicture
            src={bannerImage}
            alt={bannerTitle || DEFAULT_HERO_ALT}
            loading="eager"
            fetchPriority="high"
            decoding="async"
          />
          <div className="zeira-schedule-hero-content">
            <h1>{bannerTitle}</h1>
            {bannerBody && <p>{bannerBody}</p>}
            {section.label && section.link && (
              <div className="zeira-schedule-hero-actions">
                <button className="zeira-btn zeira-btn-ghost" onClick={() => ctx.go(section.link)}>
                  {section.label} <ArrowRight size={16} />
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    )
  }

  const activeCustom = customSlides ? customSlides[currentSlide] : null
  const currentImage = activeCustom?.mediaId
    ? (siteMediaUrl(activeCustom.mediaId) ?? siteMediaUrl(profile.heroMediaId) ?? DEFAULT_HERO_IMAGE)
    : currentSlide === 0 && profile.heroMediaId
      ? (siteMediaUrl(profile.heroMediaId) ?? DEFAULT_HERO_IMAGE)
      : fallbackSlides[currentSlide]
  const currentTitle = activeCustom?.title?.trim() || section.title?.trim() || profile.name
  const currentBody = activeCustom?.body?.trim() || section.body?.trim() || profile.description
  const currentLabel = activeCustom?.caption?.trim() || section.label || ''
  const currentLink = activeCustom?.link || section.link || ''

  return (
    <div className="zeira-hero-band">
      <section className="zeira-hero shell" aria-label="Beranda studio">
      <StudioPicture
        key={currentImage}
        className="zeira-hero-image"
        src={currentImage}
        alt={currentTitle ? `${currentTitle} - ${DEFAULT_HERO_ALT}` : DEFAULT_HERO_ALT}
        loading="eager"
        fetchPriority="high"
        decoding="async"
        style={{ animation: 'fadeIn 0.6s ease-in-out' }}
      />
      <div className="zeira-hero-scrim" />
      {totalSlides > 1 && (
        <div className="zeira-hero-top">
          <span className="zeira-hero-count">
            {String(currentSlide + 1).padStart(2, '0')} / {String(totalSlides).padStart(2, '0')}
          </span>
        </div>
      )}
      <div className="zeira-hero-center" key={`text-${currentSlide}`}>
        <h1>{currentTitle}</h1>
        {currentBody && <p>{currentBody}</p>}
        {currentLabel && currentLink && (
          <button className="zeira-btn zeira-btn-ghost" onClick={() => ctx.go(currentLink)}>
            {currentLabel} <ArrowRight size={16} />
          </button>
        )}
      </div>
      {totalSlides > 1 && (
        <>
          <button
            className="zeira-hero-arrow zeira-hero-prev"
            aria-label="Gambar sebelumnya"
            onClick={() => setSlideIndex((value) => (value + totalSlides - 1) % totalSlides)}
          >
            <ChevronLeft size={21} />
          </button>
          <button
            className="zeira-hero-arrow zeira-hero-next"
            aria-label="Gambar berikutnya"
            onClick={() => setSlideIndex((value) => (value + 1) % totalSlides)}
          >
            <ChevronRight size={21} />
          </button>
          <div className="zeira-hero-dots" aria-label="Pilih gambar hero">
            {Array.from({ length: totalSlides }).map((_, index) => (
              <button
                key={index}
                type="button"
                className={index === currentSlide ? 'active' : ''}
                aria-label={`Gambar ${index + 1}`}
                aria-current={index === currentSlide ? 'true' : undefined}
                onClick={() => setSlideIndex(index)}
              >
                <span className="zeira-hero-dot-bar" aria-hidden="true" />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
    </div>
  )
}
