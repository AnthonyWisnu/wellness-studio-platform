import { useEffect, useState } from 'react'
import { ArrowUpRight, CreditCard, Radio, Tent, UsersRound } from 'lucide-react'
import { api, type ExecutiveMetricsResponse } from '../../shared/api'
import { CategoryBreakdownCard } from './overview/CategoryBreakdownCard'
import { WeeklyOccupancyChart } from './overview/WeeklyOccupancyChart'

export function SuperadminOverview({ go }: { go?: (path: string) => void }) {
  const [data, setData] = useState<ExecutiveMetricsResponse | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const res = await api<ExecutiveMetricsResponse>('/admin/executive-metrics')
        if (active) setData(res)
      } catch {
        // Biarkan null
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const totalRevenue = data?.totalRevenueIdr ?? 0
  const monthlyRevenue = data?.monthlyRevenueIdr ?? 0
  const monthlyTx = data?.monthlyTransactionsCount ?? 0
  const disputedCount = data?.disputedTransactionsCount ?? 0
  const disputedAmount = data?.disputedAmountIdr ?? 0
  const completedPayout = data?.completedPayoutAmountIdr ?? 0
  const completedPayoutCount = data?.completedPayoutCount ?? 0
  const pendingPayoutCount = data?.pendingPayoutCount ?? 0
  const avgOccupancy = data?.avgOccupancyPct ?? 0

  return (
    <div className="superadmin-cockpit">
      <div className="metrics-grid">
        <div className="metric-card">
          <span className="metric-label">Pendapatan Kotor Gateway</span>
          <strong className="metric-value">
            {loading ? '...' : `Rp ${totalRevenue.toLocaleString('id-ID')}`}
          </strong>
          <span className="metric-hint positive">
            Bulan ini: Rp {monthlyRevenue.toLocaleString('id-ID')} ({monthlyTx} transaksi, sebelum MDR)
          </span>
        </div>
        <div className="metric-card">
          <span className="metric-label">Total Pencairan Selesai</span>
          <strong className="metric-value">
            {loading ? '...' : `Rp ${completedPayout.toLocaleString('id-ID')}`}
          </strong>
          <span className="metric-hint">
            {completedPayoutCount} pencairan selesai · {pendingPayoutCount} menunggu proses
          </span>
        </div>
        <div className="metric-card">
          <span className="metric-label">Transaksi Perlu Tinjauan</span>
          <strong className="metric-value">{loading ? '...' : disputedCount}</strong>
          <span className={`metric-hint${disputedCount > 0 ? ' warning' : ''}`}>
            {disputedCount > 0
              ? `Senilai Rp ${disputedAmount.toLocaleString('id-ID')} (dispute/refund Midtrans)`
              : 'Tidak ada sengketa pembayaran aktif'}
          </span>
        </div>
        <div className="metric-card">
          <span className="metric-label">Rata-rata Okupansi Matras</span>
          <strong className="metric-value">{loading ? '...' : `${avgOccupancy}%`}</strong>
          <span className="metric-hint positive">Keterisian sesi kelas bulan berjalan</span>
        </div>
        <div className="metric-card">
          <span className="metric-label">Pendaftar Event Baru (Leads)</span>
          <strong className="metric-value">{loading ? '...' : (data?.eventLeadsCount ?? 0)}</strong>
          <span className="metric-hint">
            Non-member dari {data?.totalEventRegistrations ?? 0} total registrasi
          </span>
        </div>
        <div className="metric-card">
          <span className="metric-label">Instruktur Aktif</span>
          <strong className="metric-value">{loading ? '...' : (data?.activeCoaches ?? 0)}</strong>
          <span className="metric-hint">Pelatih aktif terdaftar di studio</span>
        </div>
      </div>

      <div className="analytics-dual-grid">
        <WeeklyOccupancyChart weekly={data?.weeklyOccupancy ?? []} avgOccupancyPct={avgOccupancy} />
        <CategoryBreakdownCard categories={data?.categories ?? []} />
      </div>

      <div className="card cockpit-actions-card">
        <div className="card-head">
          <div>
            <h3>Pintasan Strategis Pemilik Studio</h3>
            <p>Akses cepat ke konfigurasi sentral dan otorisasi wewenang tim.</p>
          </div>
        </div>
        <div className="quick-action-grid">
          <button className="button button-outline" onClick={() => go?.('/dashboard/accounts')}>
            <UsersRound size={16} /> Kelola Hak Akses Staf <ArrowUpRight size={14} />
          </button>
          <button className="button button-outline" onClick={() => go?.('/dashboard/policy')}>
            <CreditCard size={16} /> Aturan & Prefix Studio <ArrowUpRight size={14} />
          </button>
          <button className="button button-outline" onClick={() => go?.('/dashboard/events')}>
            <Tent size={16} /> Kelola Event Komunitas <ArrowUpRight size={14} />
          </button>
          <button className="button button-outline" onClick={() => go?.('/dashboard/payment')}>
            <Radio size={16} /> Pengaturan Midtrans <ArrowUpRight size={14} />
          </button>
        </div>
      </div>
    </div>
  )
}
