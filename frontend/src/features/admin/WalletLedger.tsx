import type { Dispatch, SetStateAction } from 'react'
import { ArrowLeft, Download, FileSpreadsheet, RotateCcw } from 'lucide-react'
import type { AdminWalletLedger, AdminWalletRecord } from '../../shared/api'
import { AdminStateBox } from '../../shared/components/AdminStateBox'
import { money } from '../../shared/format'
import { dateTime, kindLabel } from './finance-format'
import type { ExportFormat } from './finance-types'

type Props = {
  selectedWallet: AdminWalletRecord
  setSelectedWallet: Dispatch<SetStateAction<AdminWalletRecord | null>>
  ledger: AdminWalletLedger | null
  setLedger: Dispatch<SetStateAction<AdminWalletLedger | null>>
  ledgerLoading: boolean
  ledgerPage: number
  setLedgerPage: Dispatch<SetStateAction<number>>
  ledgerKind: string
  setLedgerKind: Dispatch<SetStateAction<string>>
  ledgerFrom: string
  setLedgerFrom: Dispatch<SetStateAction<string>>
  ledgerTo: string
  setLedgerTo: Dispatch<SetStateAction<string>>
  exporting: boolean
  onExportLedger: (customerId: string, format: ExportFormat) => void
  timezone: string
}

const LEDGER_KINDS = Object.entries(kindLabel)

export function WalletLedger({
  selectedWallet,
  setSelectedWallet,
  ledger,
  setLedger,
  ledgerLoading,
  ledgerPage,
  setLedgerPage,
  ledgerKind,
  setLedgerKind,
  ledgerFrom,
  setLedgerFrom,
  ledgerTo,
  setLedgerTo,
  exporting,
  onExportLedger,
  timezone,
}: Props) {
  const hasFilter = Boolean(ledgerKind || ledgerFrom || ledgerTo)

  function handleBack() {
    setSelectedWallet(null)
    setLedger(null)
  }

  function resetLedgerFilters() {
    setLedgerKind('')
    setLedgerFrom('')
    setLedgerTo('')
    setLedgerPage(1)
  }

  const totalPages = ledger ? Math.max(1, Math.ceil(ledger.total / ledger.limit)) : 1

  return (
    <div className="panel admin-finance-ledger">
      <div className="finance-ledger-topbar">
        <button type="button" className="button button-outline" onClick={handleBack}>
          <ArrowLeft size={16} aria-hidden="true" /> Kembali ke Daftar Saldo
        </button>

        <div className="finance-ledger-exports">
          <button
            type="button"
            className="button button-primary"
            disabled={exporting}
            onClick={() => onExportLedger(selectedWallet.customerId, 'xlsx')}
          >
            <FileSpreadsheet size={15} aria-hidden="true" />
            {exporting ? 'Menyiapkan...' : 'Ekspor Excel (.xlsx)'}
          </button>
          <button
            type="button"
            className="button button-outline"
            disabled={exporting}
            onClick={() => onExportLedger(selectedWallet.customerId, 'csv')}
          >
            <Download size={15} aria-hidden="true" /> CSV
          </button>
        </div>
      </div>

      <div className="admin-finance-record-head">
        <div>
          <span className="eyebrow">BUKU SALDO PELANGGAN</span>
          <h3>{selectedWallet.customerName}</h3>
          <p>
            {selectedWallet.customerEmail} · Saldo aktif:{' '}
            <strong className="finance-tabular">
              {money(ledger?.customer.balanceIdr ?? selectedWallet.balanceIdr)}
            </strong>
          </p>
        </div>
      </div>

      <div className="finance-ledger-filters live-form">
        <label>
          Jenis Mutasi
          <select
            value={ledgerKind}
            onChange={(e) => {
              setLedgerKind(e.target.value)
              setLedgerPage(1)
            }}
          >
            <option value="">Semua jenis mutasi</option>
            {LEDGER_KINDS.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <label>
          Dari Tanggal
          <input
            type="date"
            value={ledgerFrom}
            max={ledgerTo || undefined}
            onChange={(e) => {
              setLedgerFrom(e.target.value)
              setLedgerPage(1)
            }}
          />
        </label>
        <label>
          Sampai Tanggal
          <input
            type="date"
            value={ledgerTo}
            min={ledgerFrom || undefined}
            onChange={(e) => {
              setLedgerTo(e.target.value)
              setLedgerPage(1)
            }}
          />
        </label>
        {hasFilter && (
          <button type="button" className="button button-outline" onClick={resetLedgerFilters}>
            <RotateCcw size={15} aria-hidden="true" /> Reset
          </button>
        )}
      </div>

      {ledgerLoading ? (
        <AdminStateBox variant="loading" message="Memuat mutasi buku saldo pelanggan..." />
      ) : (
        ledger && (
          <>
            {ledger.items.length === 0 ? (
              <AdminStateBox
                variant="empty"
                message={
                  hasFilter
                    ? 'Tidak ada mutasi saldo yang cocok dengan filter ini.'
                    : 'Belum ada riwayat mutasi saldo pada akun ini.'
                }
                action={
                  hasFilter ? (
                    <button type="button" className="button button-outline" onClick={resetLedgerFilters}>
                      Reset Filter
                    </button>
                  ) : undefined
                }
              />
            ) : (
              ledger.items.map((entry) => (
                <div className="admin-finance-entry" key={entry.id}>
                  <div>
                    <strong>{kindLabel[entry.kind] ?? entry.kind}</strong>
                    <small>
                      {dateTime(entry.createdAt, timezone)} · {entry.reference}
                    </small>
                  </div>
                  <div>
                    <strong
                      className={`finance-tabular ${entry.amountIdr > 0 ? 'admin-finance-credit' : 'admin-finance-debit'}`}
                    >
                      {entry.amountIdr > 0 ? '+' : '-'}
                      {money(Math.abs(entry.amountIdr))}
                    </strong>
                    <small className="finance-tabular">Saldo sesudah: {money(entry.balanceAfterIdr)}</small>
                  </div>
                </div>
              ))
            )}

            <div className="admin-finance-pagination">
              <button
                type="button"
                className="button button-outline"
                disabled={ledgerPage <= 1}
                onClick={() => setLedgerPage((value) => value - 1)}
              >
                Sebelumnya
              </button>
              <span>
                Halaman {ledgerPage} dari {totalPages} ({ledger.total} entri)
              </span>
              <button
                type="button"
                className="button button-outline"
                disabled={ledgerPage >= totalPages}
                onClick={() => setLedgerPage((value) => value + 1)}
              >
                Berikutnya
              </button>
            </div>
          </>
        )
      )}
    </div>
  )
}
