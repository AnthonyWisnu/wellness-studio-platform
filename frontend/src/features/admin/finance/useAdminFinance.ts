import { useEffect, useState, type FormEvent } from 'react'
import {
  api,
  type AdminPaymentSyncResult,
  type AdminWalletLedger,
  type AdminWalletRecord,
} from '../../../shared/api'
import { errorMessage } from '../../../shared/errors'
import type { Listing, Tab } from '../finance-types'

function extractFilename(header: string | null): string {
  const match = header?.match(/filename="?([^";]+)"?/i)
  return match?.[1] || 'laporan-keuangan.csv'
}

export function useAdminFinance(canReports: boolean, show: (message: string) => void) {
  const [tab, setTab] = useState<Tab>(canReports ? 'bookings' : 'withdrawals')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [kind, setKind] = useState('')
  const [needsReview, setNeedsReview] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [refresh, setRefresh] = useState(0)
  const [data, setData] = useState<Listing | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null)
  const [selectedWallet, setSelectedWallet] = useState<AdminWalletRecord | null>(null)
  const [ledgerPage, setLedgerPage] = useState(1)
  const [ledger, setLedger] = useState<AdminWalletLedger | null>(null)
  const [ledgerLoading, setLedgerLoading] = useState(false)

  function switchTab(next: Tab) {
    setTab(next); setSearch(''); setQuery(''); setStatus(''); setKind(''); setNeedsReview(''); setFrom(''); setTo('')
    setPage(1); setData(null); setError(''); setSelectedWallet(null); setLedger(null)
  }

  useEffect(() => {
    if (tab === 'withdrawals') { setLoading(false); return }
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
    setLoading(true); setError('')
    void api<Listing>(`/admin/${tab}?${params}`)
      .then((value) => { if (active) setData(value) })
      .catch((problem) => { if (active) { setError(errorMessage(problem, 'Gagal memuat laporan.')); setData(null) } })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [tab, query, status, kind, needsReview, from, to, page, refresh])

  useEffect(() => {
    if (!selectedWallet) return
    let active = true
    setLedgerLoading(true); setLedger(null)
    void api<AdminWalletLedger>(`/admin/wallets/${selectedWallet.customerId}/entries?page=${ledgerPage}&limit=20`)
      .then((value) => { if (active) setLedger(value) })
      .catch((problem) => { if (active) show(errorMessage(problem, 'Gagal memuat laporan.')) })
      .finally(() => { if (active) setLedgerLoading(false) })
    return () => { active = false }
  }, [selectedWallet, ledgerPage, refresh, show])

  function searchNow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPage(1)
    setQuery(search.trim())
  }

  async function exportCsv() {
    if (exporting) return
    const params = new URLSearchParams()
    if (query) params.set('q', query)
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    if (status) params.set('status', status)
    if (kind) params.set('kind', kind)
    if (needsReview) params.set('needsReview', needsReview)
    setExporting(true)
    try {
      const response = await fetch(`/api/v1/admin/payments/export?${params.toString()}`, {
        credentials: 'same-origin',
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null
        show(body?.message || 'Gagal mengunduh laporan CSV.')
        return
      }
      const truncated = response.headers.get('X-Export-Truncated') === 'true'
      const maxRows = response.headers.get('X-Export-Max-Rows') || '5000'
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = extractFilename(response.headers.get('Content-Disposition'))
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      if (truncated) {
        show(`Laporan CSV terpotong di batas ${maxRows} baris. Persempit rentang tanggal agar semua transaksi terekspor.`)
      } else {
        show('Laporan keuangan CSV (zona waktu studio) berhasil diunduh.')
      }
    } catch {
      show('Gagal terhubung saat mengunduh laporan CSV.')
    } finally {
      setExporting(false)
    }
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
    tab, switchTab, search, setSearch, status, setStatus, kind, setKind,
    needsReview, setNeedsReview, from, setFrom, to, setTo,
    page, setPage, reload: () => setRefresh((v) => v + 1), data, loading, error,
    exporting, syncingOrderId, syncPayment,
    selectedWallet, setSelectedWallet, ledgerPage, setLedgerPage, ledger, setLedger, ledgerLoading,
    totalPages: data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1,
    searchNow, exportCsv,
  }
}
