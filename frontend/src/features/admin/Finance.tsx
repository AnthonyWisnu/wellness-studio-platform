import { Download, RefreshCw } from 'lucide-react'
import type { Actor } from '../../shared/api'
import { FinanceFilters } from './FinanceFilters'
import { FinanceList } from './FinanceList'
import { WalletLedger } from './WalletLedger'
import { computeFinanceKpi } from './finance/compute-kpi'
import { FinanceKpiCards } from './finance/FinanceKpiCards'
import { FinanceWithdrawals } from './finance/FinanceWithdrawals'
import { useAdminFinance } from './finance/useAdminFinance'
import './Finance.css'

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
  const state = useAdminFinance(canReports, show)
  const kpiStats = computeFinanceKpi(state.tab, state.data)

  return (
    <section className="admin-workspace admin-finance">
      <div className="admin-workspace-head" style={{ justifyContent: 'flex-end', marginBottom: '10px' }}>
        <div style={{ display: 'flex', gap: '8px' }}>
          {canReports && (
            <button
              className="button button-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              disabled={state.exporting}
              onClick={() => void state.exportCsv()}
            >
              <Download size={15} /> {state.exporting ? 'Menyiapkan CSV...' : 'Unduh Laporan CSV'}
            </button>
          )}
          <button className="button button-outline" onClick={state.reload}>
            <RefreshCw size={15} /> Muat Ulang
          </button>
        </div>
      </div>

      <FinanceKpiCards stats={kpiStats} />

      <div className="filter-list admin-finance-tabs">
        {canReports && (
          <>
            <button className={state.tab === 'bookings' ? 'selected' : ''} onClick={() => state.switchTab('bookings')}>
              Booking
            </button>
            <button className={state.tab === 'payments' ? 'selected' : ''} onClick={() => state.switchTab('payments')}>
              Pembayaran
            </button>
            <button className={state.tab === 'wallets' ? 'selected' : ''} onClick={() => state.switchTab('wallets')}>
              Saldo Pelanggan
            </button>
          </>
        )}
        {canPayouts && (
          <button className={state.tab === 'withdrawals' ? 'selected' : ''} onClick={() => state.switchTab('withdrawals')}>
            Antrean Penarikan
          </button>
        )}
      </div>

      {state.tab === 'withdrawals' ? (
        <FinanceWithdrawals timezone={timezone} show={show} />
      ) : state.tab === 'wallets' && state.selectedWallet ? (
        <WalletLedger
          tab={state.tab}
          selectedWallet={state.selectedWallet}
          setSelectedWallet={state.setSelectedWallet}
          ledger={state.ledger}
          setLedger={state.setLedger}
          ledgerLoading={state.ledgerLoading}
          ledgerPage={state.ledgerPage}
          setLedgerPage={state.setLedgerPage}
          timezone={timezone}
        />
      ) : (
        <>
          <FinanceFilters
            tab={state.tab}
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
            searchNow={state.searchNow}
          />
          {state.error && <div className="panel live-error" role="alert">{state.error}</div>}
          {state.loading && <p className="admin-finance-empty">Memuat catatan...</p>}
          <FinanceList
            tab={state.tab}
            data={state.data}
            loading={state.loading}
            totalPages={state.totalPages}
            timezone={timezone}
            page={state.page}
            setPage={state.setPage}
            setSelectedWallet={state.setSelectedWallet}
            setLedgerPage={state.setLedgerPage}
            syncingOrderId={state.syncingOrderId}
            onSyncPayment={(orderId) => void state.syncPayment(orderId)}
          />
        </>
      )}
    </section>
  )
}
