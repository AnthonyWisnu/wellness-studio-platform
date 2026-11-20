import { ArrowUpRight, Clock, FileText } from 'lucide-react'
import { localDateTime, money } from '../../shared/format'

export type CustomerWithdrawal = {
  id: string
  amountIdr: number
  destinationType: 'bank' | 'ewallet'
  providerCode: string
  accountNumber: string
  accountName: string
  status: 'pending' | 'completed' | 'rejected'
  rejectedReason?: string | null
  transferRefNote?: string | null
  hasProof?: boolean
  proofUrl?: string | null
  createdAt: string
}

export function WalletWithdrawalsHistory({
  withdrawals,
  timezone,
}: {
  withdrawals: CustomerWithdrawal[]
  timezone: string
}) {
  if (!withdrawals.length) return null

  return (
    <>
      <div className="live-section-head" style={{ marginTop: '24px' }}>
        <h2>Status Penarikan Dana</h2>
      </div>
      <div className="panel">
        {withdrawals.slice(0, 5).map((w) => (
          <div className="dashboard-wallet-entry" key={w.id}>
            <span className={w.status === 'completed' ? 'is-credit' : 'is-debit'}>
              {w.status === 'pending' ? <Clock size={18} /> : <ArrowUpRight size={18} />}
            </span>
            <div>
              <strong>
                Penarikan ke {w.providerCode} · {w.accountNumber} ({w.accountName})
              </strong>
              <small>
                {localDateTime(w.createdAt, timezone)} · Status:{' '}
                <span
                  style={{
                    fontWeight: 600,
                    color:
                      w.status === 'completed'
                        ? '#16a34a'
                        : w.status === 'rejected'
                          ? '#dc2626'
                          : '#d97706',
                  }}
                >
                  {w.status === 'completed'
                    ? 'Berhasil Ditransfer'
                    : w.status === 'rejected'
                      ? `Ditolak: ${w.rejectedReason || 'Nama/rekening tidak sesuai'}`
                      : 'Menunggu Verifikasi Staf Keuangan'}
                </span>
                {w.transferRefNote && (
                  <span style={{ display: 'block', color: '#64748b', marginTop: '2px' }}>
                    Nomor Referensi: {w.transferRefNote}
                  </span>
                )}
                {w.hasProof && (
                  <a
                    href={`/api/v1/me/wallet/withdrawals/${w.id}/proof`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      color: '#15803d',
                      fontWeight: 600,
                      marginTop: '3px',
                      textDecoration: 'underline',
                    }}
                  >
                    <FileText size={12} /> Lihat bukti transfer
                  </a>
                )}
              </small>
            </div>
            <div className="dashboard-wallet-amount">
              <strong>{money(w.amountIdr)}</strong>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
