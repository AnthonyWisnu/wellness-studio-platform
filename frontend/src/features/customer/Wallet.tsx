import { useCallback, useEffect, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { api } from '../../shared/api'
import { errorMessage } from '../../shared/errors'
import { localDateTime, money, walletEntryKindLabel } from '../../shared/format'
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
  minWithdrawalIdr = 10000,
  show,
  onChanged,
}: {
  balance: number
  timezone: string
  minWithdrawalIdr?: number
  show: (text: string) => void
  onChanged: () => Promise<void>
}) {
  const [entries, setEntries] = useState<WalletEntry[]>([])
  const [withdrawals, setWithdrawals] = useState<CustomerWithdrawal[]>([])
  const [payoutAvailable, setPayoutAvailable] = useState(true)
  const [withdrawOpen, setWithdrawOpen] = useState(false)

  const loadData = useCallback(() => {
    void api<WalletEntry[]>('/me/wallet/entries?limit=20')
      .then(setEntries)
      .catch((error) => show(errorMessage(error)))

    void api<CustomerWithdrawal[]>('/me/wallet/withdrawals')
      .then(setWithdrawals)
      .catch(() => {})

    void api<{ available: boolean }>('/me/wallet/withdrawals/availability')
      .then((res) => setPayoutAvailable(res.available))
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
            disabled={balance < minWithdrawalIdr}
            title={
              balance < minWithdrawalIdr
                ? `Batas minimum pencairan saldo adalah ${money(minWithdrawalIdr)}`
                : undefined
            }
          >
            <ArrowUpRight size={15} /> Tarik Saldo ke Rekening / E-Wallet
          </button>
          {!payoutAvailable && balance >= minWithdrawalIdr && (
            <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#991b1b', lineHeight: 1.5 }} role="status">
              Layanan pengajuan pencairan sementara belum tersedia. Hubungi pengelola studio.
            </p>
          )}
          {balance < minWithdrawalIdr && (
            <p style={{ margin: '8px 0 0', fontSize: '11px', color: 'var(--color-muted)', lineHeight: 1.5 }}>
              * Batas minimum pencairan dana adalah <strong>{money(minWithdrawalIdr)}</strong>. Saldo aktif Anda sebesar{' '}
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
                <strong>{walletEntryKindLabel(entry.kind, entry.amountIdr)}</strong>
                <small>
                  {localDateTime(entry.createdAt, timezone)} ·{' '}
                  {entry.amountIdr >= 0 ? 'Kredit saldo' : 'Debit saldo'}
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
        minWithdrawalIdr={minWithdrawalIdr}
        payoutAvailable={payoutAvailable}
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
