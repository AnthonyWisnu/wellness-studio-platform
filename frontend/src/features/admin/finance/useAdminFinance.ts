import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  api,
  type AdminPaymentSyncResult,
  type AdminWalletLedger,
  type AdminWalletRecord,
  type WithdrawalSummary,
} from '../../../shared/api'
import { errorMessage } from '../../../shared/errors'
import type { ExportDataset, ExportFormat, Listing, Tab } from '../finance-types'

function extractFilename(header: string | null, fallback: string): string {
  const match = header?.match(/filename="?([^";]+)"?/i)
  return match?.[1] || fallback
}

function resolveInitialFinanceState(canReports: boolean): { tab: Tab; needsReview: string } {
  const params = new URLSearchParams(window.location.search)
  const rawTab = params.get('tab') as Tab | null
  const allowed: Tab[] = canReports
    ? ['bookings', 'payments', 'wallets', 'withdrawals']
    : ['withdrawals']
  const tab: Tab = rawTab && allowed.includes(rawTab)
    ? rawTab
    : canReports
      ? 'payments'
      : 'withdrawals'
  const rawReview = params.get('needsReview')
  const needsReview =
    tab === 'payments' && (rawReview === 'true' || rawReview === 'false') ? rawReview : ''
  return { tab, needsReview }
}

export function useAdminFinance(
  canReports: boolean,
  canPayouts: boolean,
  show: (message: string) => void,
) {
  const [initialState] = useState(() => resolveInitialFinanceState(canReports))
  const [tab, setTab] = useState<Tab>(initialState.tab)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [kind, setKind] = useState('')
  const [needsReview, setNeedsReview] = useState(initialState.needsReview)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [refresh, setRefresh] = useState(0)
  const [data, setData] = useState<Listing | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null)

  const [withdrawalSummary, setWithdrawalSummary] = useState<WithdrawalSummary | null>(null)

  const [selectedWallet, setSelectedWallet] = useState<AdminWalletRecord | null>(null)
  const [ledgerPage, setLedgerPage] = useState(1)
  const [ledgerKind, setLedgerKind] = useState('')
  const [ledgerFrom, setLedgerFrom] = useState('')
  const [ledgerTo, setLedgerTo] = useState('')
  const [ledger, setLedger] = useState<AdminWalletLedger | null>(null)
  const [ledgerLoading, setLedgerLoading] = useState(false)

  function switchTab(next: Tab) {
    setTab(next)
    setSearch('')
    setQuery('')
    setStatus('')
    setKind('')
    setNeedsReview('')
    setFrom('')
    setTo('')
    setPage(1)
    setData(null)
    setError('')
    setSelectedWallet(null)
    setLedger(null)
    setLedgerKind('')
    setLedgerFrom('')
    setLedgerTo('')
  }

  function resetFilters() {
    setSearch('')
    setQuery('')
    setStatus('')
    setKind('')
    setNeedsReview('')
    setFrom('')
    setTo('')
    setPage(1)
  }

  const activeFilterCount =
    (query ? 1 : 0) +
    (status ? 1 : 0) +
    (kind ? 1 : 0) +
    (needsReview ? 1 : 0) +
    (from || to ? 1 : 0)

  const loadWithdrawalSummary = useCallback(() => {
    if (!canPayouts && !canReports) return
    void api<WithdrawalSummary>('/admin/finance/withdrawals/summary')
      .then(setWithdrawalSummary)
      .catch(() => null)
  }, [canPayouts, canReports])

  useEffect(() => {
    if (tab === 'withdrawals') {
      setLoading(false)
      loadWithdrawalSummary()
      return
    }
    let active = true
    const params = new URLSearchParams({ page: String(page), limit: '20' })
    if (query) params.set('q', query)
    if (tab !== 'wallets') {
      if (from) params.set('from', from)
      if (to) params.set('to', to)
      if (status) params.set('status', status)
    }
    if (tab === 'payments') {
      if (kind) params.set('kind', kind)
      if (needsReview) params.set('needsReview', needsReview)
    }
    setLoading(true)
    setError('')
    void api<Listing>(`/admin/${tab}?${params}`)
      .then((value) => {
        if (active) setData(value)
      })
      .catch((problem) => {
        if (active) {
          setError(errorMessage(problem, 'Gagal memuat laporan.'))
          setData(null)
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [tab, query, status, kind, needsReview, from, to, page, refresh, loadWithdrawalSummary])

  useEffect(() => {
    if (!selectedWallet) return
    let active = true
    const params = new URLSearchParams({ page: String(ledgerPage), limit: '20' })
    if (ledgerKind) params.set('kind', ledgerKind)
    if (ledgerFrom) params.set('from', ledgerFrom)
    if (ledgerTo) params.set('to', ledgerTo)
    setLedgerLoading(true)
    setLedger(null)
    void api<AdminWalletLedger>(`/admin/wallets/${selectedWallet.customerId}/entries?${params}`)
      .then((value) => {
        if (active) setLedger(value)
      })
      .catch((problem) => {
        if (active) show(errorMessage(problem, 'Gagal memuat buku saldo pelanggan.'))
      })
      .finally(() => {
        if (active) setLedgerLoading(false)
      })
    return () => {
      active = false
    }
  }, [selectedWallet, ledgerPage, ledgerKind, ledgerFrom, ledgerTo, refresh, show])

  function searchNow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPage(1)
    setQuery(search.trim())
  }

  async function downloadExportFile(endpoint: string, fallbackFilename: string): Promise<boolean> {
    if (exporting) return false
    setExporting(true)
    try {
      const response = await fetch(endpoint, { credentials: 'same-origin' })
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null
        show(body?.message || 'Gagal mengunduh file laporan keuangan.')
        return false
      }
      const truncated = response.headers.get('X-Export-Truncated') === 'true'
      const rowCountRaw = response.headers.get('X-Export-Row-Count')
      const maxRows = response.headers.get('X-Export-Max-Rows') || '5000'
      const rowCount = rowCountRaw ? Number(rowCountRaw) : null
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = extractFilename(response.headers.get('Content-Disposition'), fallbackFilename)
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)

      if (truncated) {
        show(
          `File diunduh (${rowCount ?? maxRows} baris), terpotong di batas ${maxRows} baris. Persempit rentang tanggal agar seluruh data ikut terekspor.`,
        )
      } else if (rowCount === 0) {
        show('File berhasil diunduh, namun berisi 0 baris untuk filter aktif saat ini.')
      } else if (rowCount !== null) {
        show(`File laporan berhasil diunduh (${rowCount} baris data, zona waktu studio).`)
      } else {
        show('File laporan keuangan berhasil diunduh.')
      }
      return true
    } catch {
      show('Gagal terhubung saat mengunduh laporan keuangan.')
      return false
    } finally {
      setExporting(false)
    }
  }

  async function exportDataset(
    dataset: ExportDataset,
    format: ExportFormat,
    useActiveFilters: boolean,
  ): Promise<boolean> {
    const activeSearch = search.trim() || query
    if (dataset === 'workbook') {
      const params = new URLSearchParams()
      if (useActiveFilters) {
        if (from) params.set('from', from)
        if (to) params.set('to', to)
      }
      return downloadExportFile(
        `/api/v1/admin/finance/export-workbook?${params.toString()}`,
        'laporan-keuangan-lengkap.xlsx',
      )
    }

    const params = new URLSearchParams({ format })
    if (dataset === 'payments') {
      if (useActiveFilters && tab === 'payments') {
        if (activeSearch) params.set('q', activeSearch)
        if (status) params.set('status', status)
        if (kind) params.set('kind', kind)
        if (needsReview) params.set('needsReview', needsReview)
        if (from) params.set('from', from)
        if (to) params.set('to', to)
      } else if (useActiveFilters && (from || to)) {
        if (from) params.set('from', from)
        if (to) params.set('to', to)
      }
      return downloadExportFile(
        `/api/v1/admin/payments/export?${params.toString()}`,
        `laporan-pembayaran.${format}`,
      )
    }

    if (dataset === 'bookings') {
      if (useActiveFilters && tab === 'bookings') {
        if (activeSearch) params.set('q', activeSearch)
        if (status) params.set('status', status)
        if (from) params.set('from', from)
        if (to) params.set('to', to)
      } else if (useActiveFilters && (from || to)) {
        if (from) params.set('from', from)
        if (to) params.set('to', to)
      }
      return downloadExportFile(
        `/api/v1/admin/bookings/export?${params.toString()}`,
        `laporan-booking-kelas.${format}`,
      )
    }

    if (dataset === 'wallets') {
      if (useActiveFilters && tab === 'wallets' && activeSearch) {
        params.set('q', activeSearch)
      }
      return downloadExportFile(
        `/api/v1/admin/wallets/export?${params.toString()}`,
        `laporan-saldo-pelanggan.${format}`,
      )
    }

    if (useActiveFilters && (from || to)) {
      if (from) params.set('from', from)
      if (to) params.set('to', to)
    }
    return downloadExportFile(
      `/api/v1/admin/finance/withdrawals/export?${params.toString()}`,
      `laporan-penarikan-dana.${format}`,
    )
  }

  async function exportWithdrawalsDirect(
    filters: { status?: string; q?: string; from?: string; to?: string },
    format: ExportFormat,
  ): Promise<boolean> {
    const params = new URLSearchParams({ format })
    if (filters.status) params.set('status', filters.status)
    if (filters.q) params.set('q', filters.q)
    if (filters.from) params.set('from', filters.from)
    if (filters.to) params.set('to', filters.to)
    return downloadExportFile(
      `/api/v1/admin/finance/withdrawals/export?${params.toString()}`,
      `laporan-penarikan-dana.${format}`,
    )
  }

  async function exportLedger(customerId: string, format: ExportFormat): Promise<boolean> {
    const params = new URLSearchParams({ format })
    if (ledgerKind) params.set('kind', ledgerKind)
    if (ledgerFrom) params.set('from', ledgerFrom)
    if (ledgerTo) params.set('to', ledgerTo)
    return downloadExportFile(
      `/api/v1/admin/wallets/${customerId}/entries/export?${params.toString()}`,
      `buku-saldo-pelanggan.${format}`,
    )
  }

  async function syncPayment(orderId: string) {
    if (syncingOrderId) return
    setSyncingOrderId(orderId)
    try {
      const res = await api<AdminPaymentSyncResult>(`/admin/payments/${encodeURIComponent(orderId)}/sync`, {
        method: 'POST',
      })
      if (res.needsFinanceReview) {
        show(`Order ${orderId} ditandai Perlu Tinjauan (${res.providerStatus ?? 'dispute Midtrans'}).`)
      } else if (res.providerStatus === 'not_started') {
        show(`Order ${orderId} belum dimulai atau belum tercatat di Midtrans.`)
      } else {
        show(`Sinkronisasi ${orderId} selesai. Status pembayaran: ${res.paymentStatus ?? '-'}.`)
      }
      setRefresh((v) => v + 1)
    } catch (problem) {
      show(errorMessage(problem, 'Gagal menyinkronkan status transaksi ke Midtrans.'))
    } finally {
      setSyncingOrderId(null)
    }
  }

  return {
    tab,
    switchTab,
    search,
    setSearch,
    query,
    status,
    setStatus,
    kind,
    setKind,
    needsReview,
    setNeedsReview,
    from,
    setFrom,
    to,
    setTo,
    page,
    setPage,
    activeFilterCount,
    resetFilters,
    reload: () => setRefresh((v) => v + 1),
    data,
    loading,
    error,
    withdrawalSummary,
    refreshWithdrawalSummary: loadWithdrawalSummary,
    exporting,
    exportDataset,
    exportWithdrawalsDirect,
    exportLedger,
    syncingOrderId,
    syncPayment,
    selectedWallet,
    setSelectedWallet,
    ledgerPage,
    setLedgerPage,
    ledgerKind,
    setLedgerKind,
    ledgerFrom,
    setLedgerFrom,
    ledgerTo,
    setLedgerTo,
    ledger,
    setLedger,
    ledgerLoading,
    totalPages: data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1,
    searchNow,
  }
}
