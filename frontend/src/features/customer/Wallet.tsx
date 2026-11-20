import { useCallback, useEffect, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { api } from '../../shared/api'
import { errorMessage } from '../../shared/errors'
import { localDateTime, money } from '../../shared/format'
import { WalletWithdrawModal } from './WalletWithdrawModal'
import { WalletWithdrawalsHistory, type CustomerWithdrawal } from './WalletWithdrawalsHistory'

type WalletEntry = {
  id: number
  amountIdr: number
  balanceAfterIdr: number
  kind: string
  createdAt: string
}

export function CustomerWalletPanel({
  balance,
  timezone,
  show,
  onChanged,
}: {
  balance: number
  timezone: string
  show: (text: string) => void
  onChanged: () => Promise<void>
}) {
  const [entries, setEntries] = useState<WalletEntry[]>([])
  const [withdrawals, setWithdrawals] = useState<CustomerWithdrawal[]>([])
  const [withdrawOpen, setWithdrawOpen] = useState(false)

  const loadData = useCallback(() => {
    void api<WalletEntry[]>('/me/wallet/entries?limit=20')
      .then(setEntries)
      .catch((error) => show(errorMessage(error)))

    void api<CustomerWithdrawal[]>('/me/wallet/withdrawals')
      .then(setWithdrawals)
      .catch(() => {})
  }, [show])

  useEffect(() => {
    loadData()
  }, [loadData])

  return (
    <>
      <div className="panel dashboard-wallet-balance">
        <span className="eyebrow">SALDO KELAS ANDA</span>
        <strong>{money(balance)}</strong>
        <p>Saldo dapat digunakan untuk membeli kelas langsung atau dicairkan ke rekening bank / e-wallet.</p>
        <div style={{ marginTop: '12px' }}>
          <button
            type="button"
            className="button button-outline"
            onClick={() => setWithdrawOpen(true)}
            disabled={balance < 10000}
            title={balance < 10000 ? 'Batas minimum pencairan saldo adalah Rp 10.000' : undefined}
          >
            <ArrowUpRight size={15} /> Tarik Saldo ke Rekening / E-Wallet
          </button>
          {balance < 10000 && (
            <p style={{ margin: '8px 0 0', fontSize: '11px', color: 'var(--color-muted)', lineHeight: 1.5 }}>
              * Batas minimum pencairan dana adalah <strong>Rp 10.000</strong>. Saldo aktif Anda sebesar{' '}
              <strong>{money(balance)}</strong> dapat digunakan langsung sebagai potongan saat memesan kelas berikutnya.
            </p>
          )}
        </div>
      </div>

      <WalletWithdrawalsHistory withdrawals={withdrawals} timezone={timezone} />

      <div className="live-section-head" style={{ marginTop: '24px' }}>
        <h2>Riwayat Mutasi Saldo</h2>
      </div>
      <div className="panel">
        {entries.length ? (
          entries.map((entry) => (
            <div className="dashboard-wallet-entry" key={entry.id}>
              <span className={entry.amountIdr >= 0 ? 'is-credit' : 'is-debit'}>
                {entry.amountIdr >= 0 ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
              </span>
              <div>
                <strong>
                  {entry.kind === 'payout_withdrawal'
                    ? 'Penarikan dana saldo'
                    : entry.kind === 'payout_refund'
                      ? 'Pengembalian penarikan ditolak'
                      : entry.amountIdr >= 0
                        ? 'Saldo masuk'
                        : 'Saldo digunakan'}
                </strong>
                <small>
                  {localDateTime(entry.createdAt, timezone)} · {entry.kind.replace(/_/g, ' ')}
                </small>
              </div>
              <div className="dashboard-wallet-amount">
                <strong>
                  {entry.amountIdr >= 0 ? '+' : '-'}
                  {money(Math.abs(entry.amountIdr))}
                </strong>
                <small>Sisa {money(entry.balanceAfterIdr)}</small>
              </div>
            </div>
          ))
        ) : (
          <p>Belum ada perubahan saldo.</p>
        )}
      </div>

      <WalletWithdrawModal
        open={withdrawOpen}
        balance={balance}
        onClose={() => setWithdrawOpen(false)}
        onSuccess={() => {
          loadData()
          void onChanged().catch((error) => show(errorMessage(error)))
        }}
        show={show}
      />
    </>
  )
}
