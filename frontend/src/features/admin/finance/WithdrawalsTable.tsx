import { Check, FileText, X } from 'lucide-react'
import { AdminStateBox } from '../../../shared/components/AdminStateBox'
import { localDateTime, money } from '../../../shared/format'
import type { WalletWithdrawal } from '../finance-types'

type Props = {
  items: WalletWithdrawal[]
  timezone: string
  onSelectComplete: (item: WalletWithdrawal) => void
  onSelectReject: (item: WalletWithdrawal) => void
}

function statusMeta(status: WalletWithdrawal['status']) {
  if (status === 'completed') return { cls: 'tag-green', text: 'Selesai' }
  if (status === 'rejected') return { cls: 'tag-red', text: 'Ditolak' }
  return { cls: 'tag-gold', text: 'Menunggu Transfer' }
}

export function WithdrawalsTable({ items, timezone, onSelectComplete, onSelectReject }: Props) {
  if (items.length === 0) {
    return (
      <AdminStateBox
        variant="empty"
        message="Tidak ada pengajuan penarikan saldo sesuai filter saat ini."
      />
    )
  }

  return (
    <>
      <div className="admin-table-scroll finance-desktop-table">
        <table className="admin-account-table finance-data-table">
          <thead>
            <tr>
              <th>Pelanggan</th>
              <th>Tujuan Transfer</th>
              <th className="finance-col-num">Nominal</th>
              <th>Status & Referensi</th>
              <th>Waktu Pengajuan</th>
              <th className="admin-account-action-head">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {items.map((w) => {
              const badge = statusMeta(w.status)
              return (
                <tr key={w.id}>
                  <td>
                    <strong>{w.customerName || 'Pelanggan'}</strong>
                    <small>{w.customerEmail}</small>
                  </td>
                  <td>
                    <strong>{w.providerCode} · {w.accountNumber}</strong>
                    <small>a.n. {w.accountName}</small>
                  </td>
                  <td className="finance-col-num">
                    <strong className="finance-tabular admin-finance-credit">{money(w.amountIdr)}</strong>
                  </td>
                  <td>
                    <span className={`tag ${badge.cls}`}>{badge.text}</span>
                    {w.transferRefNote && <small>Ref: {w.transferRefNote}</small>}
                    {w.proofUrl && (
                      <a
                        href={w.proofUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="finance-proof-link"
                      >
                        <FileText size={13} aria-hidden="true" /> Bukti Transfer
                      </a>
                    )}
                    {w.rejectedReason && (
                      <small className="finance-review-note">Alasan: {w.rejectedReason}</small>
                    )}
                  </td>
                  <td>
                    <small>{localDateTime(w.createdAt, timezone)}</small>
                  </td>
                  <td className="admin-account-action-cell">
                    {w.status === 'pending' ? (
                      <div className="finance-withdrawal-actions">
                        <button
                          type="button"
                          className="button button-create finance-row-action-btn"
                          onClick={() => onSelectComplete(w)}
                        >
                          <Check size={14} aria-hidden="true" /> Selesai
                        </button>
                        <button
                          type="button"
                          className="button button-danger finance-row-action-btn"
                          onClick={() => onSelectReject(w)}
                        >
                          <X size={14} aria-hidden="true" /> Tolak
                        </button>
                      </div>
                    ) : (
                      <small className="finance-muted">Selesai diproses</small>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Kartu mobile (<= 767px) */}
      <div className="admin-finance-list finance-mobile-cards finance-mobile-padded">
        {items.map((w) => {
          const badge = statusMeta(w.status)
          return (
            <article key={w.id} className="panel admin-finance-record">
              <div className="admin-finance-record-head">
                <div>
                  <span className="eyebrow">PENARIKAN DANA</span>
                  <h3>{w.customerName || 'Pelanggan'}</h3>
                  <p>{w.customerEmail}</p>
                </div>
                <div className="admin-finance-record-meta">
                  <strong className="finance-tabular admin-finance-credit">{money(w.amountIdr)}</strong>
                  <span className={`tag ${badge.cls}`}>{badge.text}</span>
                </div>
              </div>
              <div className="admin-finance-details">
                <span>{w.providerCode} · {w.accountNumber}</span>
                <span>a.n. {w.accountName}</span>
                <span>{localDateTime(w.createdAt, timezone)}</span>
                {w.transferRefNote && <span>Ref: {w.transferRefNote}</span>}
              </div>
              {w.proofUrl && (
                <a href={w.proofUrl} target="_blank" rel="noopener noreferrer" className="finance-proof-link">
                  <FileText size={14} aria-hidden="true" /> Lihat Bukti Transfer
                </a>
              )}
              {w.rejectedReason && (
                <p className="finance-review-note">Alasan ditolak: {w.rejectedReason}</p>
              )}
              {w.status === 'pending' && (
                <div className="finance-withdrawal-actions">
                  <button
                    type="button"
                    className="button button-create"
                    onClick={() => onSelectComplete(w)}
                  >
                    <Check size={15} aria-hidden="true" /> Selesai Transfer
                  </button>
                  <button
                    type="button"
                    className="button button-danger"
                    onClick={() => onSelectReject(w)}
                  >
                    <X size={15} aria-hidden="true" /> Tolak
                  </button>
                </div>
              )}
            </article>
          )
        })}
      </div>
    </>
  )
}
