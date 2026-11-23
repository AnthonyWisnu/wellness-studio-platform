import type { ExecutiveMetricsResponse } from '../../../shared/api'
import { money } from '../../../shared/format'

type Props = {
  data: ExecutiveMetricsResponse
}

export function ExecutiveKpiGrid({ data }: Props) {
  const monthlyClean = data.monthlyCleanRevenueIdr ?? data.monthlyRevenueIdr
  const totalClean = data.cleanRevenueIdr ?? data.totalRevenueIdr
  const monthlyCleanTx = data.monthlyCleanTransactionsCount ?? data.monthlyTransactionsCount
  const completedPayout = data.completedPayoutAmountIdr ?? 0
  const monthlyPayout = data.monthlyCompletedPayoutAmountIdr ?? 0
  const completedPayoutCount = data.completedPayoutCount ?? 0
  const weeklyAvg = data.weeklyAvgOccupancyPct ?? data.avgOccupancyPct

  return (
    <section className="cockpit-kpi-grid" aria-label="Ringkasan indikator utama studio">
      <article className="cockpit-kpi-card">
        <span className="cockpit-kpi-label">Pendapatan Bersih Bulan Ini</span>
        <strong className="cockpit-kpi-value">{money(monthlyClean)}</strong>
        <span className="cockpit-kpi-hint is-positive">
          {monthlyCleanTx} transaksi bersih · Total kumulatif {money(totalClean)} (sebelum MDR)
        </span>
      </article>

      <article className="cockpit-kpi-card">
        <span className="cockpit-kpi-label">Pencairan Selesai</span>
        <strong className="cockpit-kpi-value">{money(completedPayout)}</strong>
        <span className={`cockpit-kpi-hint${data.pendingPayoutCount > 0 ? ' is-warning' : ''}`}>
          Bulan ini {money(monthlyPayout)} ({completedPayoutCount} selesai · {data.pendingPayoutCount} menunggu)
        </span>
      </article>

      <article className="cockpit-kpi-card">
        <span className="cockpit-kpi-label">Liabilitas Dompet Member</span>
        <strong className="cockpit-kpi-value">{money(data.totalWalletLiabilityIdr)}</strong>
        <span className="cockpit-kpi-hint">
          Total saldo kredit pelanggan yang tersimpan dan dapat digunakan untuk booking atau penarikan
        </span>
      </article>

      <article className="cockpit-kpi-card">
        <span className="cockpit-kpi-label">Okupansi Matras Bulan Ini</span>
        <strong className="cockpit-kpi-value">{data.avgOccupancyPct}%</strong>
        <span className="cockpit-kpi-hint is-positive">
          Rata-rata 7 hari minggu ini: {weeklyAvg}% keterisian kapasitas
        </span>
      </article>
    </section>
  )
}
