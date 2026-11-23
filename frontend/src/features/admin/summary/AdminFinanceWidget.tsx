import { ArrowRightLeft, FileSpreadsheet, Wallet } from 'lucide-react'

type Props = {
  canReports: boolean
  canPayouts: boolean
  go?: (path: string) => void
}

export function AdminFinanceWidget({ canReports, canPayouts, go }: Props) {
  return (
    <section className="card widget-card">
      <div className="card-head">
        <div>
          <h3>Keuangan & Kas Studio</h3>
          <p>Akses laporan transaksi, ekspor CSV, mutasi dompet, dan verifikasi pencairan sesuai izin Anda.</p>
        </div>
        <div className="widget-actions">
          <button type="button" className="button button-primary" onClick={() => go?.('/dashboard/finance')}>
            <Wallet size={15} aria-hidden="true" /> Buka Laporan Keuangan
          </button>
        </div>
      </div>

      <div className="metrics-grid">
        {canReports && (
          <button
            type="button"
            className="metric-card admin-shortcut-card"
            onClick={() => go?.('/dashboard/finance')}
          >
            <span className="metric-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <FileSpreadsheet size={15} aria-hidden="true" /> Transaksi & CSV
            </span>
            <span className="metric-hint">Audit pembayaran Midtrans, booking kelas, dan saldo dompet member.</span>
          </button>
        )}
        {canPayouts && (
          <button
            type="button"
            className="metric-card admin-shortcut-card"
            onClick={() => go?.('/dashboard/finance')}
          >
            <span className="metric-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <ArrowRightLeft size={15} aria-hidden="true" /> Antrean Pencairan
            </span>
            <span className="metric-hint">Verifikasi pengajuan tarik saldo dan unggah bukti transfer bank.</span>
          </button>
        )}
      </div>
    </section>
  )
}
