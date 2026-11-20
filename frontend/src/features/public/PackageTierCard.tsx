import { ArrowRight, Check } from 'lucide-react'
import type { Packages } from '../../shared/api'
import { money } from '../../shared/format'

type Props = {
  option: Packages['options'][number]
  baseDurationMonths: number
  baseMonthlyRate: number
  isFeatured: boolean
  quota: number
  memberDays: number
  levels: string
  busy: boolean
  onBuy: (id: string) => void
}

export function PackageTierCard({
  option,
  baseDurationMonths,
  baseMonthlyRate,
  isFeatured,
  quota,
  memberDays,
  levels,
  busy,
  onBuy,
}: Props) {
  const monthlyPrice = Math.round(option.priceIdr / Math.max(1, option.durationMonths))
  const rawFullPrice = Math.round(baseMonthlyRate * option.durationMonths)
  const savingsIdr =
    option.durationMonths > baseDurationMonths ? Math.max(0, rawFullPrice - option.priceIdr) : 0
  const discountPct = savingsIdr > 0 && rawFullPrice > 0 ? Math.round((savingsIdr / rawFullPrice) * 100) : 0
  const isMaxDuration = !isFeatured && option.durationMonths >= 6 && discountPct > 0
  const totalSessions = quota > 0 ? quota * option.durationMonths : null

  return (
    <article
      className={
        isFeatured
          ? 'zeira-plan-card zeira-plan-featured'
          : isMaxDuration
            ? 'zeira-plan-card zeira-plan-bestvalue'
            : 'zeira-plan-card'
      }
    >
      <div className="zeira-plan-head">
        <div className="saas-split-badge">
          {isFeatured ? (
            <>
              <span className="saas-split-segment seg-blue">REKOMENDASI</span>
              {discountPct > 0 && <span className="saas-split-segment seg-teal">HEMAT {discountPct}%</span>}
            </>
          ) : isMaxDuration ? (
            <>
              <span className="saas-split-segment seg-violet">NILAI MAKSIMAL</span>
              <span className="saas-split-segment seg-green">HEMAT {discountPct}%</span>
            </>
          ) : discountPct > 0 ? (
            <>
              <span className="saas-split-segment seg-ink">PAKET</span>
              <span className="saas-split-segment seg-teal">HEMAT {discountPct}%</span>
            </>
          ) : (
            <>
              <span className="saas-split-segment seg-ink">STARTER</span>
              <span className="saas-split-segment seg-slate">FLEKSIBEL</span>
            </>
          )}
        </div>
        <h3>{option.durationMonths} Bulan</h3>
      </div>

      <div className="zeira-plan-price-block">
        <strong>{money(option.priceIdr)}</strong>
        <div className="zeira-plan-rate-row">
          <span>{money(monthlyPrice)} / bulan</span>
          {savingsIdr > 0 && <small>Hemat {money(savingsIdr)}</small>}
        </div>
      </div>

      <ul className="zeira-plan-specs">
        {totalSessions !== null && (
          <li>
            <Check size={14} /> Total {totalSessions} jatah kelas ({quota}/bln)
          </li>
        )}
        <li>
          <Check size={14} /> Visibilitas jadwal {memberDays} hari ke depan
        </li>
        {levels && (
          <li>
            <Check size={14} /> Akses tingkat {levels}
          </li>
        )}
      </ul>

      <button
        className={`zeira-btn ${isFeatured || isMaxDuration ? 'zeira-btn-primary' : 'zeira-btn-outline'}`}
        disabled={busy}
        onClick={() => onBuy(option.id)}
      >
        Pilih Paket <ArrowRight size={15} />
      </button>
    </article>
  )
}
