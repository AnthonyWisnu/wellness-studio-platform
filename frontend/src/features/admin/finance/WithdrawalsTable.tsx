import { Check, FileText, X } from 'lucide-react'
import { localDateTime, money } from '../../../shared/format'
import type { WalletWithdrawal } from '../finance-types'

type Props = {
  items: WalletWithdrawal[]
  timezone: string
  onSelectComplete: (item: WalletWithdrawal) => void
  onSelectReject: (item: WalletWithdrawal) => void
}

export function WithdrawalsTable({ items, timezone, onSelectComplete, onSelectReject }: Props) {
  return (
    <table className="admin-account-table">
      <thead>
        <tr>
          <th>Pelanggan</th>
          <th>Tujuan Transfer</th>
          <th>Nominal</th>
          <th>Status</th>
          <th>Waktu</th>
          <th>Aksi</th>
        </tr>
      </thead>
      <tbody>
        {items.map((w) => (
          <tr key={w.id}>
            <td>
              <strong>{w.customerName || 'Pelanggan'}</strong>
              <small>{w.customerEmail}</small>
            </td>
            <td>
              <strong>{w.providerCode} · {w.accountNumber}</strong>
              <small>a.n. {w.accountName}</small>
            </td>
            <td>
              <strong style={{ color: '#166534' }}>{money(w.amountIdr)}</strong>
            </td>
            <td>
              <span className={`tag ${w.status === 'completed' ? 'tag-green' : w.status === 'rejected' ? 'tag-red' : 'tag-gold'}`}>
                {w.status === 'completed' ? 'Selesai' : w.status === 'rejected' ? 'Ditolak' : 'Menunggu Transfer'}
              </span>
              {w.transferRefNote && <small style={{ display: 'block', marginTop: '2px' }}>Ref: {w.transferRefNote}</small>}
              {w.proofUrl && (
                <a
                  href={w.proofUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#166534', fontWeight: 600, marginTop: '3px', textDecoration: 'underline' }}
                >
                  <FileText size={12} /> Bukti Transfer
                </a>
              )}
              {w.rejectedReason && <small style={{ display: 'block', marginTop: '2px', color: '#b91c1c' }}>Alasan: {w.rejectedReason}</small>}
            </td>
            <td>
              <small>{localDateTime(w.createdAt, timezone)}</small>
            </td>
            <td>
              {w.status === 'pending' ? (
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="button button-create"
                    style={{ padding: '4px 10px', fontSize: '12px', minHeight: '34px' }}
                    onClick={() => onSelectComplete(w)}
                  >
                    <Check size={13} /> Selesai
                  </button>
                  <button
                    type="button"
                    className="button button-danger"
                    style={{ padding: '4px 10px', fontSize: '12px', minHeight: '34px' }}
                    onClick={() => onSelectReject(w)}
                  >
                    <X size={13} /> Tolak
                  </button>
                </div>
              ) : (
                <small style={{ color: '#64748b' }}>Selesai diproses</small>
              )}
            </td>
          </tr>
        ))}
        {!items.length && (
          <tr>
            <td colSpan={6} style={{ textAlign: 'center', padding: '28px', color: '#64748b' }}>
              Tidak ada data penarikan saldo sesuai filter.
            </td>
          </tr>
        )}
      </tbody>
    </table>
  )
}
