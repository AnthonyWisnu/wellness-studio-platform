import { useState } from 'react'
import type { SiteSection } from '../../shared/api'
import { levelName } from '../../shared/format'
import { HomePackageSection } from './HomePackageSection'
import { PackageTierCard } from './PackageTierCard'
import { splitMembershipFeatureItems } from './membership-benefits-utils'
import type { SiteBlockContext } from './public-types'

export function PublicPackages({ section, ctx }: { section: SiteSection; ctx: SiteBlockContext }) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const options = [...(ctx.packages?.options ?? [])].sort((a, b) => a.durationMonths - b.durationMonths)
  const featured = section.featuredPackageOptionIds.length
    ? options.filter((option) => section.featuredPackageOptionIds.includes(option.id))
    : options
  const shown = ctx.page === 'home' ? featured : options
  const selected = shown.find((option) => option.id === selectedId) ?? shown[0]
  const quota = ctx.packages?.monthlyClassQuota ?? 0
  const levels = ctx.packages?.accessLevels.map(levelName).join(', ') ?? ''
  const benefitsSection = ctx.site.pages.membership.find((entry) => entry.type === 'features')
  const benefits = benefitsSection?.visible
    ? splitMembershipFeatureItems(benefitsSection.items).memberItems
    : []

  const packageState =
    ctx.packagesStatus === 'loading' ? (
      <p role="status">Memuat pilihan paket...</p>
    ) : ctx.packagesStatus === 'error' ? (
      <div role="alert">
        Paket belum dapat dimuat.{' '}
        <button className="zeira-btn zeira-btn-outline" onClick={ctx.retryPackages}>
          Coba lagi
        </button>
      </div>
    ) : (
      <p>Belum ada paket yang tersedia.</p>
    )

  if (ctx.page === 'home') {
    return (
      <HomePackageSection
        section={section}
        ctx={ctx}
        shown={shown}
        selected={selected}
        onSelect={setSelectedId}
        quota={quota}
        levels={levels}
        benefits={benefits}
        packageState={packageState}
      />
    )
  }

  const baseMonthlyRate = options.length > 0 ? options[0].priceIdr / Math.max(1, options[0].durationMonths) : 0

  return (
    <section className="zeira-section shell zeira-membership-packages">
      <div id="pilihan-paket" className="zeira-package-options zeira-pricing-showcase">
        <div className="zeira-pricing-header">
          <div>
            <div className="saas-split-badge">
              <span className="saas-split-segment seg-ink">PAKET MEMBER</span>
              <span className="saas-split-segment seg-teal">AKTIF INSTAN</span>
            </div>
            <h2>{section.title}</h2>
            {section.body && <p>{section.body}</p>}
          </div>
          {ctx.packagesStatus === 'ready' && ctx.packages && (
            <div className="zeira-pricing-meta-strip">
              <span>{quota} kelas / bln kalender</span>
              <span>Jadwal {ctx.memberDays} hari</span>
              <span>Semua tingkat</span>
            </div>
          )}
        </div>
        {options.length ? (
          <div className={`zeira-plan-grid zeira-plan-grid-${Math.min(options.length, 4)}`}>
            {options.map((option) => (
              <PackageTierCard
                key={option.id}
                option={option}
                baseDurationMonths={options[0].durationMonths}
                baseMonthlyRate={baseMonthlyRate}
                isFeatured={section.featuredPackageOptionIds.includes(option.id)}
                quota={quota}
                memberDays={ctx.memberDays}
                levels={levels}
                busy={ctx.busy}
                onBuy={ctx.buyPackage}
              />
            ))}
          </div>
        ) : (
          <div className="zeira-empty">{packageState}</div>
        )}
      </div>
    </section>
  )
}
