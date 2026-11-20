import { AlertTriangle, RefreshCw } from 'lucide-react'
import type { AdminPaymentRecord } from '../../../shared/api'
import { money } from '../../../shared/format'
import { dateTime, label } from '../finance-format'

type Props = {
  row: AdminPaymentRecord
  timezone: string
  syncingOrderId: string | null
  onSync: (orderId: string) => void
}

export function PaymentRecordCard({ row, timezone, syncingOrderId, onSync }: Props) {
  const needsReview = Boolean(row.needsFinanceReview)
  const canSync = row.status === 'pending' || needsReview
  const isSyncing = syncingOrderId === row.orderId
  const title =
    row.kind !== 'package'
      ? row.classTitle || 'Transaksi'
      : `Paket ${row.durationMonths ?? '-'} bulan`

  return (
    <article
      className={`panel admin-finance-record${needsReview ? ' admin-finance-record-alert' : ''}`}
    >
      <div className="admin-finance-record-head">
        <div>
          <span className="eyebrow">
            {row.kind === 'class'
              ? 'PEMBAYARAN KELAS'
              : row.kind === 'event'
                ? 'PEMBAYARAN EVENT'
                : 'PEMBELIAN PAKET'}
          </span>
          <h3>{title}</h3>
          <p>
            {row.customerName} · {row.customerEmail}
          </p>
        </div>
        <div className="admin-finance-record-meta">
          <strong>{money(row.grossAmountIdr)}</strong>
          <div className="admin-finance-badges">
            <span
              className={`tag ${row.status === 'success' ? 'tag-green' : row.status === 'pending' ? 'tag-gold' : 'tag-gray'}`}
            >
              {label(row.status)}
            </span>
            {needsReview && <span className="tag tag-red">Perlu Tinjauan</span>}
          </div>
        </div>
      </div>

      {needsReview && (
        <div className="admin-finance-review-banner" role="alert">
          <AlertTriangle size={15} />
          <span>
            {row.reviewNote ||
              'Transaksi ditandai untuk tinjauan keuangan pasca-settlement Midtrans.'}
          </span>
        </div>
      )}

      <div className="admin-finance-record-foot">
        <div className="admin-finance-details">
          <span>Midtrans: {row.providerStatus ?? 'Menunggu proses'}</span>
          <span>{dateTime(row.createdAt, timezone)}</span>
          <span>Order: {row.orderId}</span>
        </div>
        {canSync && (
          <button
            type="button"
            className="button button-outline admin-finance-sync-btn"
            disabled={syncingOrderId !== null}
            onClick={() => onSync(row.orderId)}
          >
            <RefreshCw size={14} /> {isSyncing ? 'Menyinkronkan...' : 'Cek Status Midtrans'}
          </button>
        )}
      </div>
    </article>
  )
}
