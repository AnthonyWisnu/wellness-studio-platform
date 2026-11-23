import { useMemo, useState } from 'react'
import { FileSpreadsheet, RefreshCw } from 'lucide-react'
import type { Actor } from '../../shared/api'
import { AdminPageHeader } from '../../shared/components/AdminPageHeader'
import { AdminTabBar, type AdminTabItem } from '../../shared/components/AdminTabBar'
import { FinanceFilters } from './FinanceFilters'
import { FinanceList } from './FinanceList'
import { WalletLedger } from './WalletLedger'
import { computeFinanceKpi } from './finance/compute-kpi'
import { FinanceExportDialog } from './finance/FinanceExportDialog'
import { FinanceKpiCards } from './finance/FinanceKpiCards'
import { FinanceWithdrawals } from './finance/FinanceWithdrawals'
import { useAdminFinance } from './finance/useAdminFinance'
import './Finance.css'

type FinanceTabId = 'bookings' | 'payments' | 'wallets' | 'withdrawals'

export function AdminFinancePanel({
  actor,
  timezone,
  show,
}: {
  actor?: Actor
  timezone: string
  show: (message: string) => void
}) {
  const fullFinance = actor?.role === 'superadmin' || actor?.role === 'finance'
  const canReports = fullFinance || Boolean(actor?.permissions?.includes('finance_reports'))
  const canPayouts = fullFinance || Boolean(actor?.permissions?.includes('finance_payouts'))
  const state = useAdminFinance(canReports, canPayouts, show)
  const [withdrawalsReloadTick, setWithdrawalsReloadTick] = useState(0)
  const [exportDialogOpen, setExportDialogOpen] = useState(false)

  const kpiStats = computeFinanceKpi(state.tab, state.data, state.withdrawalSummary)

  const tabItems: AdminTabItem<FinanceTabId>[] = []
  if (canReports) {
    tabItems.push(
      { id: 'payments', label: 'Pembayaran Midtrans' },
      { id: 'bookings', label: 'Booking Kelas' },
      { id: 'wallets', label: 'Saldo Pelanggan' },
    )
  }
  if (canPayouts) {
    const pendingBadge = state.withdrawalSummary?.pendingCount
    tabItems.push({
      id: 'withdrawals',
      label: pendingBadge ? `Antrean Penarikan (${pendingBadge})` : 'Antrean Penarikan',
    })
  }

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = []
    if (state.search.trim() || state.query) parts.push(`Pencarian "${state.search.trim() || state.query}"`)
    if (state.status) parts.push(`Status: ${state.status}`)
    if (state.kind && state.tab === 'payments') parts.push(`Jenis: ${state.kind}`)
    if (state.needsReview === 'true' && state.tab === 'payments') parts.push('Hanya sengketa/tinjauan')
    if (state.from || state.to) parts.push(`Tanggal: ${state.from || 'awal'} s.d. ${state.to || 'sekarang'}`)
    return parts.length > 0
      ? `Filter aktif: ${parts.join(' · ')}`
      : 'Tidak ada filter aktif pada tab saat ini (akan mengekspor seluruh data hingga 5.000 baris).'
  }, [state.search, state.query, state.status, state.kind, state.needsReview, state.from, state.to, state.tab])

  function handleReload() {
    if (state.tab === 'withdrawals') {
      setWithdrawalsReloadTick((prev) => prev + 1)
      state.refreshWithdrawalSummary()
    } else {
      state.reload()
    }
  }

  return (
    <section className="admin-workspace admin-finance">
      <AdminPageHeader
        actions={
          <>
            {(canReports || canPayouts) && (
              <button
                type="button"
                className="button button-primary"
                disabled={state.exporting}
                onClick={() => setExportDialogOpen(true)}
              >
                <FileSpreadsheet size={15} aria-hidden="true" />
                {state.exporting ? 'Menyiapkan File...' : 'Ekspor Excel / CSV'}
              </button>
            )}
            <button type="button" className="button button-outline" onClick={handleReload}>
              <RefreshCw size={15} aria-hidden="true" /> Muat Ulang
            </button>
          </>
        }
      />

      <FinanceKpiCards stats={kpiStats} />

      <AdminTabBar
        items={tabItems}
        activeId={state.tab}
        ariaLabel="Kategori laporan keuangan"
        onChange={(nextTab) => state.switchTab(nextTab)}
      />

      {state.tab === 'withdrawals' ? (
        <FinanceWithdrawals
          timezone={timezone}
          reloadTick={withdrawalsReloadTick}
          exporting={state.exporting}
          onExport={(filters, fmt) => void state.exportWithdrawalsDirect(filters, fmt)}
          onSummaryStale={state.refreshWithdrawalSummary}
          show={show}
        />
      ) : state.tab === 'wallets' && state.selectedWallet ? (
        <WalletLedger
          selectedWallet={state.selectedWallet}
          setSelectedWallet={state.setSelectedWallet}
          ledger={state.ledger}
          setLedger={state.setLedger}
          ledgerLoading={state.ledgerLoading}
          ledgerPage={state.ledgerPage}
          setLedgerPage={state.setLedgerPage}
          ledgerKind={state.ledgerKind}
          setLedgerKind={state.setLedgerKind}
          ledgerFrom={state.ledgerFrom}
          setLedgerFrom={state.setLedgerFrom}
          ledgerTo={state.ledgerTo}
          setLedgerTo={state.setLedgerTo}
          exporting={state.exporting}
          onExportLedger={(cid, fmt) => void state.exportLedger(cid, fmt)}
          timezone={timezone}
        />
      ) : (
        <>
          <FinanceFilters
            tab={state.tab}
            timezone={timezone}
            search={state.search}
            setSearch={state.setSearch}
            status={state.status}
            setStatus={state.setStatus}
            kind={state.kind}
            setKind={state.setKind}
            needsReview={state.needsReview}
            setNeedsReview={state.setNeedsReview}
            from={state.from}
            setFrom={state.setFrom}
            to={state.to}
            setTo={state.setTo}
            setPage={state.setPage}
            activeFilterCount={state.activeFilterCount}
            onReset={state.resetFilters}
            searchNow={state.searchNow}
          />
          <FinanceList
            tab={state.tab}
            data={state.data}
            loading={state.loading}
            error={state.error}
            totalPages={state.totalPages}
            timezone={timezone}
            page={state.page}
            activeFilterCount={state.activeFilterCount}
            onResetFilters={state.resetFilters}
            onRetry={state.reload}
            setPage={state.setPage}
            setSelectedWallet={state.setSelectedWallet}
            setLedgerPage={state.setLedgerPage}
            syncingOrderId={state.syncingOrderId}
            onSyncPayment={(orderId) => void state.syncPayment(orderId)}
          />
        </>
      )}

      <FinanceExportDialog
        open={exportDialogOpen}
        activeTab={state.tab}
        canReports={canReports}
        canPayouts={canPayouts}
        activeFilterSummary={activeFilterSummary}
        exporting={state.exporting}
        onClose={() => setExportDialogOpen(false)}
        onExport={state.exportDataset}
      />
    </section>
  )
}
