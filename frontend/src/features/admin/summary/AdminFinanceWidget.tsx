import { Wallet } from 'lucide-react'
import type { ExecutiveMetricsResponse } from '../../../shared/api'
import { money } from '../../../shared/format'

type Props = {
  isSuper: boolean
  finMetrics: ExecutiveMetricsResponse | null
  go?: (path: string) => void
}

export function AdminFinanceWidget({ isSuper, finMetrics, go }: Props) {
  return (
    <section className="card widget-card">
      <div className="card-head">
        <div>
          <h3>Ikhtisar Finansial & Kas Studio</h3>
          <p>Pemantauan omzet penjualan, transaksi berhasil, dan permohonan penarikan saldo.</p>
        </div>
        <div className="widget-actions">
          <button className="button button-primary" onClick={() => go?.('/dashboard/finance')}>
            <Wallet size={14} /> Laporan Transaksi
          </button>
        </div>
      </div>
      {!isSuper ? (
        <p>Buka laporan untuk melihat transaksi, mutasi wallet, dan pengajuan penarikan sesuai izin Anda.</p>
      ) : (
        <div className="metrics-grid">
          <div className="metric-card">
            <span className="metric-label">Omzet Bulan Berjalan</span>
            <strong className="metric-value">{finMetrics ? money(finMetrics.monthlyRevenueIdr) : '...'}</strong>
            <span className="metric-hint positive">
              {finMetrics ? `${finMetrics.monthlyTransactionsCount} transaksi sukses` : 'Memuat data...'}
            </span>
          </div>
          <div className="metric-card">
            <span className="metric-label">Antrean Tarik Saldo</span>
            <strong className="metric-value">
              {finMetrics ? `${finMetrics.pendingPayoutCount} pengajuan` : '...'}
            </strong>
            <span className="metric-hint">
              {finMetrics ? `Total: ${money(finMetrics.pendingPayoutAmountIdr)}` : 'Memuat data...'}
            </span>
          </div>
          <div className="metric-card">
            <span className="metric-label">Total Saldo Dompet Member</span>
            <strong className="metric-value">
              {finMetrics ? money(finMetrics.totalWalletLiabilityIdr) : '...'}
            </strong>
            <span className="metric-hint">Kewajiban deposit member</span>
          </div>
          <div className="metric-card">
            <span className="metric-label">Gateway Pembayaran</span>
            <strong className="metric-value" style={{ fontSize: '18px' }}>Midtrans</strong>
            <span className="metric-hint positive">Pembayaran daring aktif</span>
          </div>
        </div>
      )}
    </section>
  )
}
