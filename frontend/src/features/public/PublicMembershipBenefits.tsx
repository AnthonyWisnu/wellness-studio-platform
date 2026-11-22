import { ArrowRight, Check } from 'lucide-react'
import type { SiteSection } from '../../shared/api'
import { levelName } from '../../shared/format'
import {
  DEFAULT_MEMBER_TITLE,
  DEFAULT_SINGLE_DESC,
  DEFAULT_SINGLE_TITLE,
  defaultSingleBenefits,
  splitMembershipFeatureItems,
} from './membership-benefits-utils'
import type { SiteBlockContext } from './public-types'

export function PublicMembershipBenefits({
  section,
  ctx,
}: {
  section: SiteSection
  ctx: SiteBlockContext
}) {
  const quota = ctx.packages?.monthlyClassQuota ?? 0
  const levels = ctx.packages?.accessLevels.map(levelName).join(', ') ?? ''
  const { singleHeader, memberHeader, singleItems, memberItems } = splitMembershipFeatureItems(
    section.items,
  )

  const hasCustomSingleConfig = Boolean(singleHeader || singleItems.length > 0)
  const resolvedSingleItems = hasCustomSingleConfig
    ? singleItems
    : defaultSingleBenefits(ctx.guestDays)

  const singleTitle = singleHeader?.title?.trim() || DEFAULT_SINGLE_TITLE
  const singleDesc = singleHeader?.body?.trim() || DEFAULT_SINGLE_DESC
  const memberTitle = memberHeader?.title?.trim() || DEFAULT_MEMBER_TITLE
  const memberDesc =
    memberHeader?.body?.trim() ||
    (ctx.packagesStatus === 'ready' && ctx.packages
      ? `${quota} jatah kelas per bulan kalender dengan akses tingkat ${levels}.`
      : '')

  const singleCtaLabel = section.label?.trim() || 'Lihat Jadwal'
  const singleCtaLink = section.link?.trim() || '/jadwal'

  const hasCustomVisibilityBenefit = memberItems.some((item) =>
    /visibilitas\s+jadwal|booking\s+lebih\s+awal/i.test(`${item.title} ${item.body}`),
  )

  return (
    <section className="zeira-section shell zeira-membership-compare-section">
      <div className="zeira-membership-compare">
        <div className="zeira-section-heading">
          <div>
            <h2>{section.title?.trim() || 'Pilih Ritme Latihan'}</h2>
            {section.body?.trim() && <p>{section.body}</p>}
          </div>
        </div>
        <div className="zeira-compare-grid">
          <article className="zeira-compare-single">
            <div className="saas-split-badge">
              <span className="saas-split-segment seg-ink">PER SESI</span>
              <span className="saas-split-segment seg-slate">REGULER</span>
            </div>
            <h3>{singleTitle}</h3>
            {singleDesc && <p>{singleDesc}</p>}
            {resolvedSingleItems.length > 0 && (
              <ul className="zeira-compare-benefits">
                {resolvedSingleItems.map((item, index) => (
                  <li key={`single-${item.title}-${index}`}>
                    <Check size={16} />
                    <div>
                      <h4>{item.title}</h4>
                      {item.body && <p>{item.body}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {singleCtaLabel && singleCtaLink && (
              <button className="zeira-btn zeira-btn-outline" onClick={() => ctx.go(singleCtaLink)}>
                {singleCtaLabel} <ArrowRight size={15} />
              </button>
            )}
          </article>

          <article className="zeira-compare-member">
            <div className="saas-split-badge">
              <span className="saas-split-segment seg-ink">MEMBERSHIP</span>
              <span className="saas-split-segment seg-blue">AKSES PENUH</span>
            </div>
            <h3>{memberTitle}</h3>
            {memberDesc && <p>{memberDesc}</p>}
            <ul className="zeira-compare-benefits">
              {!hasCustomVisibilityBenefit && (
                <li>
                  <Check size={16} />
                  <div>
                    <h4>Visibilitas Jadwal {ctx.memberDays} Hari</h4>
                    <p>
                      Jangkauan booking lebih awal hingga {ctx.memberDays} hari ke depan sebelum kuota kelas penuh.
                    </p>
                  </div>
                </li>
              )}
              {memberItems.map((item, index) => (
                <li key={`member-${item.title}-${index}`}>
                  <Check size={16} />
                  <div>
                    <h4>{item.title}</h4>
                    {item.body && <p>{item.body}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </article>
        </div>
      </div>
    </section>
  )
}
