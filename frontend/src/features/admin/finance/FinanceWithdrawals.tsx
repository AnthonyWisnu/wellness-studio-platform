import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Download, FileSpreadsheet, RotateCcw, Search } from 'lucide-react'
import { api } from '../../../shared/api'
import { AdminStateBox } from '../../../shared/components/AdminStateBox'
import { AdminTabBar, type AdminTabItem } from '../../../shared/components/AdminTabBar'
import { errorMessage } from '../../../shared/errors'
import type { ExportFormat, WalletWithdrawal } from '../finance-types'
import { WithdrawalDialogs } from './WithdrawalDialogs'
import { WithdrawalsTable } from './WithdrawalsTable'

type StatusFilterId = '' | 'pending' | 'completed' | 'rejected'

const STATUS_FILTERS: AdminTabItem<StatusFilterId>[] = [
  { id: '', label: 'Semua Status' },
  { id: 'pending', label: 'Menunggu Transfer' },
  { id: 'completed', label: 'Selesai Ditransfer' },
  { id: 'rejected', label: 'Ditolak' },
]

export function FinanceWithdrawals({
  timezone,
  reloadTick = 0,
  exporting = false,
  onExport,
  onSummaryStale,
  show,
}: {
  timezone: string
  reloadTick?: number
  exporting?: boolean
  onExport?: (
    filters: { status?: string; q?: string; from?: string; to?: string },
    format: ExportFormat,
  ) => void
  onSummaryStale?: () => void
  show: (message: string) => void
}) {
  const [items, setItems] = useState<WalletWithdrawal[]>([])
  const [filterStatus, setFilterStatus] = useState<StatusFilterId>('')
  const [searchInput, setSearchInput] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [completeTarget, setCompleteTarget] = useState<WalletWithdrawal | null>(null)
  const [rejectTarget, setRejectTarget] = useState<WalletWithdrawal | null>(null)
  const [refNote, setRefNote] = useState('')
  const [proofFile, setProofFile] = useState<File | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  const load = useCallback(() => {
    setLoading(true)
    const params = new URLSearchParams()
    if (filterStatus) params.set('status', filterStatus)
    if (appliedQuery) params.set('q', appliedQuery)
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    const queryStr = params.toString()
    const url = queryStr ? `/admin/finance/withdrawals?${queryStr}` : '/admin/finance/withdrawals'
    void api<WalletWithdrawal[]>(url)
      .then(setItems)
      .catch((err) => show(errorMessage(err)))
      .finally(() => setLoading(false))
  }, [filterStatus, appliedQuery, from, to, show])

  useEffect(() => {
    load()
  }, [load, reloadTick])

  async function handleComplete() {
    if (!completeTarget) return
    setBusy(true)
    try {
      const formData = new FormData()
      if (refNote.trim()) formData.append('transferRefNote', refNote.trim())
      if (proofFile) formData.append('proof', proofFile)
      await api(`/admin/finance/withdrawals/${completeTarget.id}/complete`, { method: 'POST', body: formData })
      show('Penarikan dana ditandai selesai. Saldo buku besar telah diperbarui.')
      setCompleteTarget(null)
      setRefNote('')
      setProofFile(null)
      load()
      onSummaryStale?.()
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
      setRejectTarget(null)
      setRejectReason('')
      load()
      onSummaryStale?.()
    } catch (err) {
      show(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function handleSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setAppliedQuery(searchInput.trim())
  }

  function handleReset() {
    setFilterStatus('')
    setSearchInput('')
    setAppliedQuery('')
    setFrom('')
    setTo('')
  }

  const hasFilters = Boolean(filterStatus || appliedQuery || searchInput.trim() || from || to)
  const currentFilters = {
    status: filterStatus || undefined,
    q: (searchInput.trim() || appliedQuery) || undefined,
    from: from || undefined,
    to: to || undefined,
  }

  return (
    <div className="finance-withdrawals-wrap">
      <form className="panel live-form admin-finance-filters" onSubmit={handleSearchSubmit}>
        <div className="finance-withdrawals-head-row">
          <AdminTabBar
            items={STATUS_FILTERS}
            activeId={filterStatus}
            ariaLabel="Filter status penarikan dana"
            compact
            onChange={setFilterStatus}
          />
          {onExport && (
            <div className="finance-withdrawal-exports">
              <button
                type="button"
                className="button button-outline"
                disabled={exporting}
                onClick={() => onExport(currentFilters, 'xlsx')}
              >
                <FileSpreadsheet size={15} aria-hidden="true" /> Ekspor Antrean (.xlsx)
              </button>
              <button
                type="button"
                className="button button-outline"
                disabled={exporting}
                onClick={() => onExport(currentFilters, 'csv')}
              >
                <Download size={15} aria-hidden="true" /> CSV
              </button>
            </div>
          )}
        </div>

        <div className="admin-finance-filter-grid">
          <label>
            Cari pelanggan atau no. referensi transfer
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Ketik nama, email, atau nomor ref..."
            />
          </label>
          <label>
            Tanggal Pengajuan Dari
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            Sampai Tanggal
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>

        <div className="finance-filter-actions">
          <button type="submit" className="button button-primary">
            <Search size={15} aria-hidden="true" /> Terapkan Pencarian
          </button>
          {hasFilters && (
            <button type="button" className="button button-outline" onClick={handleReset}>
              <RotateCcw size={15} aria-hidden="true" /> Reset Filter
            </button>
          )}
          <span className="admin-results-count">{items.length} permohonan</span>
        </div>
      </form>

      {loading ? (
        <AdminStateBox variant="loading" message="Memuat daftar pengajuan penarikan dana..." />
      ) : (
        <div className="panel admin-account-table-wrap">
          <WithdrawalsTable
            items={items}
            timezone={timezone}
            onSelectComplete={(w) => {
              setRefNote('')
              setProofFile(null)
              setCompleteTarget(w)
            }}
            onSelectReject={(w) => {
              setRejectReason('')
              setRejectTarget(w)
            }}
          />
        </div>
      )}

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
