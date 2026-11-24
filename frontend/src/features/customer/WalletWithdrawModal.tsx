import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowUpRight, Building2, Smartphone, X } from 'lucide-react'
import { api } from '../../shared/api'
import { CurrencyInput } from '../../shared/components/CurrencyInput'
import { errorMessage } from '../../shared/errors'
import { money } from '../../shared/format'
import { useAccessibleModal } from '../../shared/useAccessibleModal'
import '../../shared/components/ModalOverlay.css'
import { WITHDRAWAL_BANKS, WITHDRAWAL_EWALLETS } from './withdrawal-providers'

type Props = {
  open: boolean
  balance: number
  minWithdrawalIdr?: number
  payoutAvailable?: boolean
  onClose: () => void
  onSuccess: () => void
  show: (text: string) => void
}

export function WalletWithdrawModal({
  open,
  balance,
  minWithdrawalIdr = 10000,
  payoutAvailable = true,
  onClose,
  onSuccess,
  show,
}: Props) {
  const [destinationType, setDestinationType] = useState<'bank' | 'ewallet'>('bank')
  const [providerCode, setProviderCode] = useState('BCA')
  const [accountNumber, setAccountNumber] = useState('')
  const [accountName, setAccountName] = useState('')
  const [amountIdr, setAmountIdr] = useState<number>(Math.min(balance, Math.max(minWithdrawalIdr, 50000)))
  const [busy, setBusy] = useState(false)
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID())
  const dialogRef = useRef<HTMLDivElement>(null)
  useAccessibleModal({ open, onClose, containerRef: dialogRef })

  useEffect(() => {
    if (open) {
      idempotencyKeyRef.current = crypto.randomUUID()
      setAmountIdr((current) => {
        const cap = Math.min(balance, 100000000)
        if (!current || current > cap) return Math.min(cap, Math.max(minWithdrawalIdr, 50000))
        if (current < minWithdrawalIdr && cap >= minWithdrawalIdr) return minWithdrawalIdr
        return current
      })
    }
  }, [open, balance, minWithdrawalIdr])

  useEffect(() => {
    if (open) idempotencyKeyRef.current = crypto.randomUUID()
  }, [open, amountIdr, destinationType, providerCode, accountNumber, accountName])

  if (!open) return null

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!payoutAvailable) return show('Layanan data pencairan sementara belum tersedia. Hubungi pengelola studio.')
    if (!Number.isInteger(amountIdr) || amountIdr < minWithdrawalIdr) {
      return show(`Nominal penarikan minimal ${money(minWithdrawalIdr)} berupa angka bulat.`)
    }
    if (amountIdr > 100000000) return show('Nominal penarikan maksimal Rp 100.000.000 per pengajuan.')
    if (amountIdr > balance) return show('Nominal melebihi saldo dompet Anda.')
    setBusy(true)
    try {
      await api('/me/wallet/withdraw', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKeyRef.current },
        body: {
          amountIdr,
          destinationType,
          providerCode,
          accountNumber: accountNumber.trim(),
          accountName: accountName.trim(),
        },
      })
      idempotencyKeyRef.current = crypto.randomUUID()
      show('Pengajuan penarikan dana berhasil dikirim ke bagian keuangan studio.')
      onSuccess()
      onClose()
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const providers = destinationType === 'bank' ? WITHDRAWAL_BANKS : WITHDRAWAL_EWALLETS

  return (
    <div className="wellness-ticket-overlay" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="withdraw-modal-title"
        className="panel wellness-ticket-card"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 'min(480px, 100%)', boxSizing: 'border-box' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', gap: '8px' }}>
          <div>
            <span className="eyebrow">PENARIKAN DANA</span>
            <h3 id="withdraw-modal-title" style={{ margin: 0 }}>Tarik Saldo ke Rekening / E-Wallet</h3>
          </div>
          <button
            type="button"
            className="button button-text"
            aria-label="Tutup dialog"
            onClick={onClose}
            style={{
              width: '44px',
              height: '44px',
              minWidth: '44px',
              minHeight: '44px',
              padding: 0,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="live-form">
          {!payoutAvailable && (
            <div
              role="alert"
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                padding: '10px 12px',
                marginBottom: '12px',
                fontSize: '12px',
                lineHeight: 1.5,
              }}
            >
              Layanan data pencairan sementara belum tersedia karena kunci enkripsi pencairan di server belum siap. Hubungi pengelola studio.
            </div>
          )}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`button ${destinationType === 'bank' ? 'button-primary' : 'button-outline'}`}
              style={{ flex: 1, padding: '8px 12px', fontSize: '13px' }}
              onClick={() => { setDestinationType('bank'); setProviderCode('BCA') }}
            >
              <Building2 size={15} /> Transfer Bank
            </button>
            <button
              type="button"
              className={`button ${destinationType === 'ewallet' ? 'button-primary' : 'button-outline'}`}
              style={{ flex: 1, padding: '8px 12px', fontSize: '13px' }}
              onClick={() => { setDestinationType('ewallet'); setProviderCode('GOPAY') }}
            >
              <Smartphone size={15} /> E-Wallet
            </button>
          </div>

          <label>
            {destinationType === 'bank' ? 'Pilih Bank Tujuan' : 'Pilih E-Wallet Tujuan'}
            <select value={providerCode} onChange={(e) => setProviderCode(e.target.value)} required>
              {providers.map((p) => (
                <option value={p.code} key={p.code}>{p.name}</option>
              ))}
            </select>
          </label>

          <label>
            {destinationType === 'bank' ? 'Nomor Rekening' : 'Nomor Handphone Terdaftar'}
            <input
              required
              minLength={4}
              maxLength={40}
              placeholder={destinationType === 'bank' ? 'Contoh: 8820192831' : 'Contoh: 081234567890'}
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
            />
          </label>

          <label>
            Nama Lengkap Pemilik Rekening / Akun
            <input
              required
              minLength={2}
              maxLength={100}
              placeholder="Wajib sesuai buku tabungan atau akun e-wallet"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
            />
          </label>

          <label>
            Nominal Penarikan (Tersedia: {money(balance)})
            <CurrencyInput
              required
              emptyWhenZero
              min={minWithdrawalIdr}
              max={Math.min(balance, 100000000)}
              value={amountIdr}
              onChange={setAmountIdr}
            />
            <small style={{ color: 'var(--color-muted)', fontSize: '11px', marginTop: '4px', display: 'block' }}>
              Masukkan angka bulat mulai {money(minWithdrawalIdr)} hingga batas saldo tersedia (maksimal Rp100.000.000).
            </small>
          </label>

          <div
            style={{
              background: 'var(--color-surface-subtle)',
              border: '1px solid var(--color-border)',
              padding: '10px 14px',
              borderRadius: 0,
              fontSize: '12px',
              color: 'var(--color-muted)',
            }}
          >
            <p style={{ margin: '0 0 4px', fontWeight: 600, color: '#334155' }}>Syarat & Ketentuan Penarikan:</p>
            <ul style={{ margin: 0, paddingLeft: '16px', lineHeight: 1.5 }}>
              <li>Minimal penarikan {money(minWithdrawalIdr)}.</li>
              <li>Pengajuan diverifikasi oleh tim keuangan studio dan diproses sesuai jadwal transfer operasional.</li>
              <li>Saldo dompet akan ditahan sementara hingga transfer diverifikasi.</li>
            </ul>
          </div>

          <div className="modal-action-row" style={{ display: 'flex', gap: '8px', marginTop: '16px', flexWrap: 'wrap' }}>
            <button type="button" className="button button-outline" onClick={onClose} disabled={busy} style={{ flex: '1 1 160px', whiteSpace: 'normal' }}>
              Batal
            </button>
            <button
              type="submit"
              className="button button-primary"
              disabled={busy || balance < minWithdrawalIdr || !payoutAvailable}
              style={{ flex: '1 1 160px', whiteSpace: 'normal' }}
            >
              <ArrowUpRight size={15} /> Ajukan Penarikan
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
