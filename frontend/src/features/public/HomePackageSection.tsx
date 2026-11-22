import type { ReactNode } from 'react'
import { ArrowRight, Check } from 'lucide-react'
import type { Packages, SiteItem, SiteSection } from '../../shared/api'
import { money } from '../../shared/format'
import type { SiteBlockContext } from './public-types'

type Props = {
  section: SiteSection
  ctx: SiteBlockContext
  shown: Packages['options']
  selected: Packages['options'][number] | undefined
  onSelect: (id: string) => void
  quota: number
  levels: string
  benefits: SiteItem[]
  packageState: ReactNode
}

export function HomePackageSection({
  section,
  ctx,
  shown,
  selected,
  onSelect,
  quota,
  levels,
  benefits,
  packageState,
}: Props) {
  return (
    <section className="zeira-section shell zeira-home-package">
      <div className="zeira-home-package-copy">
        <h2>{section.title}</h2>
        {section.body && <p>{section.body}</p>}
        {shown.length > 0 && selected ? (
          <>
            <div className="zeira-duration-pills" role="group" aria-label="Durasi paket">
              {shown.map((option) => (
                <button
                  key={option.id}
                  className={selected.id === option.id ? 'active' : ''}
                  aria-pressed={selected.id === option.id}
                  onClick={() => onSelect(option.id)}
                >
                  {option.durationMonths} Bulan
                </button>
              ))}
            </div>
            <div className="zeira-package-price">
              <strong>{money(selected.priceIdr)}</strong>
              <small>/ {selected.durationMonths} bulan</small>
            </div>
          </>
        ) : (
          packageState
        )}
      </div>
      <div className="zeira-package-benefits">
        <div className="zeira-package-benefits-head">
          <h3>Manfaat Member</h3>
        </div>
        <ul>
          {ctx.packagesStatus === 'ready' && ctx.packages && (
            <li>
              <Check size={17} /> <span><strong>{quota} jatah kelas / bulan kalender</strong></span>
            </li>
          )}
          {ctx.packagesStatus === 'ready' && levels && (
            <li>
              <Check size={17} /> <span><strong>Akses kelas: {levels}</strong></span>
            </li>
          )}
          <li>
            <Check size={17} /> <span><strong>Visibilitas jadwal {ctx.memberDays} hari ke depan</strong></span>
          </li>
          {benefits.map((item, index) => (
            <li key={`${item.title}-${index}`}>
              <Check size={17} />
              <span className="zeira-benefit-copy">
                <strong>{item.title}</strong>
                {item.body && <small>{item.body}</small>}
              </span>
            </li>
          ))}
        </ul>
        <button
          className="zeira-btn zeira-btn-primary"
          onClick={() => ctx.go(section.link?.trim() || '/membership')}
        >
          {section.label?.trim() || 'Jelajahi Membership'} <ArrowRight size={16} />
        </button>
      </div>
    </section>
  )
}
