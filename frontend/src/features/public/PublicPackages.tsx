import { useState } from 'react'
import { ArrowRight, Check } from 'lucide-react'
import type { SiteSection } from '../../shared/api'
import { levelName } from '../../shared/format'
import { HomePackageSection } from './HomePackageSection'
import { PackageTierCard } from './PackageTierCard'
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
  const benefits = benefitsSection?.visible ? benefitsSection.items.filter((item) => item.title.trim()) : []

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
      <div className="zeira-membership-compare">
        <div className="zeira-section-heading">
          <div>
            <h2>Pilih Ritme Latihan</h2>
          </div>
        </div>
        <div className="zeira-compare-grid">
          <article className="zeira-compare-single">
            <div className="saas-split-badge">
              <span className="saas-split-segment seg-ink">PER SESI</span>
              <span className="saas-split-segment seg-slate">REGULER</span>
            </div>
            <h3>Kelas Satuan</h3>
            <p>Pesan kelas pemula sesuai jadwal dengan pembayaran fleksibel per kehadiran.</p>
            <ul className="zeira-compare-benefits">
              <li>
                <Check size={16} />
                <div>
                  <h4>Akses Kelas Pemula</h4>
                  <p>Ikuti sesi tingkat pemula sesuai jadwal studio yang tersedia.</p>
                </div>
              </li>
              <li>
                <Check size={16} />
                <div>
                  <h4>Visibilitas Jadwal {ctx.guestDays} Hari</h4>
                  <p>Lihat dan pesan kelas tersedia hingga {ctx.guestDays} hari ke depan.</p>
                </div>
              </li>
              <li>
                <Check size={16} />
                <div>
                  <h4>Tanpa Komitmen Bulanan</h4>
                  <p>Bayar langsung setiap kali sesi dipilih tanpa ikatan paket aktif.</p>
                </div>
              </li>
            </ul>
            <button className="zeira-btn zeira-btn-outline" onClick={() => ctx.go('/jadwal')}>
              Lihat Jadwal <ArrowRight size={15} />
            </button>
          </article>

          <article className="zeira-compare-member">
            <div className="saas-split-badge">
              <span className="saas-split-segment seg-ink">MEMBERSHIP</span>
              <span className="saas-split-segment seg-blue">AKSES PENUH</span>
            </div>
            <h3>Membership Studio</h3>
            {ctx.packagesStatus === 'ready' && ctx.packages && (
              <p>{quota} jatah kelas per bulan kalender dengan akses tingkat {levels}.</p>
            )}
            <ul className="zeira-compare-benefits">
              <li>
                <Check size={16} />
                <div>
                  <h4>Visibilitas Jadwal {ctx.memberDays} Hari</h4>
                  <p>Jangkauan booking lebih awal hingga {ctx.memberDays} hari ke depan sebelum kuota kelas penuh.</p>
                </div>
              </li>
              {benefits.map((item, index) => (
                <li key={`${item.title}-${index}`}>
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
