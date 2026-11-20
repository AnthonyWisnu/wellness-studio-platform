import { useCallback, useEffect, useState } from 'react'
import { api } from '../../../shared/api'
import { errorMessage } from '../../../shared/errors'
import type { WalletWithdrawal } from '../finance-types'
import { WithdrawalDialogs } from './WithdrawalDialogs'
import { WithdrawalsTable } from './WithdrawalsTable'

const STATUS_FILTERS = [
  { value: '', label: 'Semua Status' },
  { value: 'pending', label: 'Menunggu Transfer' },
  { value: 'completed', label: 'Selesai Ditransfer' },
  { value: 'rejected', label: 'Ditolak' },
] as const

export function FinanceWithdrawals({
  timezone,
  show,
}: {
  timezone: string
  show: (message: string) => void
}) {
  const [items, setItems] = useState<WalletWithdrawal[]>([])
  const [filterStatus, setFilterStatus] = useState<string>('')
  const [busy, setBusy] = useState(false)
  const [completeTarget, setCompleteTarget] = useState<WalletWithdrawal | null>(null)
  const [rejectTarget, setRejectTarget] = useState<WalletWithdrawal | null>(null)
  const [refNote, setRefNote] = useState('')
  const [proofFile, setProofFile] = useState<File | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  const load = useCallback(() => {
    setBusy(true)
    const url = filterStatus ? `/admin/finance/withdrawals?status=${filterStatus}` : '/admin/finance/withdrawals'
    void api<WalletWithdrawal[]>(url)
      .then(setItems)
      .catch((err) => show(errorMessage(err)))
      .finally(() => setBusy(false))
  }, [filterStatus, show])

  useEffect(() => {
    load()
  }, [load])

  async function handleComplete() {
    if (!completeTarget) return
    setBusy(true)
    try {
      const formData = new FormData()
      if (refNote.trim()) formData.append('transferRefNote', refNote.trim())
      if (proofFile) formData.append('proof', proofFile)
      await api(`/admin/finance/withdrawals/${completeTarget.id}/complete`, { method: 'POST', body: formData })
      show('Penarikan dana ditandai selesai. Saldo buku besar telah diperbarui.')
      setCompleteTarget(null); setRefNote(''); setProofFile(null)
      load()
    } catch (err) {
      show(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function handleReject() {
    if (!rejectTarget || !rejectReason.trim()) return
    setBusy(true)
    try {
      await api(`/admin/finance/withdrawals/${rejectTarget.id}/reject`, {
        method: 'POST',
        body: { reason: rejectReason.trim() },
      })
      show('Penarikan dana ditolak dan saldo berhasil dikembalikan ke pelanggan.')
      setRejectTarget(null); setRejectReason('')
      load()
    } catch (err) {
      show(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="panel admin-account-table-wrap" style={{ marginTop: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          {STATUS_FILTERS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`button ${filterStatus === opt.value ? 'button-primary' : 'button-outline'}`}
              style={{ padding: '6px 14px', fontSize: '0.85rem', borderRadius: 0 }}
              onClick={() => setFilterStatus(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <span className="admin-results-count">{items.length} permohonan</span>
      </div>

      <WithdrawalsTable
        items={items}
        timezone={timezone}
        onSelectComplete={(w) => { setRefNote(''); setProofFile(null); setCompleteTarget(w) }}
        onSelectReject={setRejectTarget}
      />

      <WithdrawalDialogs
        completeTarget={completeTarget}
        setCompleteTarget={setCompleteTarget}
        rejectTarget={rejectTarget}
        setRejectTarget={setRejectTarget}
        refNote={refNote}
        setRefNote={setRefNote}
        proofFile={proofFile}
        setProofFile={setProofFile}
        rejectReason={rejectReason}
        setRejectReason={setRejectReason}
        busy={busy}
        onComplete={() => void handleComplete()}
        onReject={() => void handleReject()}
      />
    </div>
  )
}
