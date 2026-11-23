import type { Dispatch, SetStateAction } from 'react'
import { AlertTriangle, CreditCard, RefreshCw, RotateCcw, WalletCards } from 'lucide-react'
import type { AdminBookingRecord, AdminPaymentRecord, AdminWalletRecord } from '../../shared/api'
import { AdminStateBox } from '../../shared/components/AdminStateBox'
import { formatDate, money } from '../../shared/format'
import { dateTime, label, sourceLabel } from './finance-format'
import { PaymentRecordCard } from './finance/PaymentRecordCard'
import type { Listing, Tab } from './finance-types'

type Props = {
  tab: Tab
  data: Listing | null
  loading: boolean
  error: string
  totalPages: number
  timezone: string
  page: number
  activeFilterCount: number
  onResetFilters: () => void
  onRetry: () => void
  setPage: Dispatch<SetStateAction<number>>
  setSelectedWallet: Dispatch<SetStateAction<AdminWalletRecord | null>>
  setLedgerPage: Dispatch<SetStateAction<number>>
  syncingOrderId: string | null
  onSyncPayment: (orderId: string) => void
}

export function FinanceList({
  tab,
  data,
  loading,
  error,
  totalPages,
  timezone,
  page,
  activeFilterCount,
  onResetFilters,
  onRetry,
  setPage,
  setSelectedWallet,
  setLedgerPage,
  syncingOrderId,
  onSyncPayment,
}: Props) {
  if (loading && !data) {
    return (
      <AdminStateBox
        variant="loading"
        message="Memuat catatan laporan keuangan berdasarkan filter aktif..."
      />
    )
  }

  if (error && !data) {
    return (
      <AdminStateBox
        variant="error"
        message={error}
        action={
          <button type="button" className="button button-primary" onClick={onRetry}>
            Coba Lagi
          </button>
        }
      />
    )
  }

  if (!data) return null

  const bookings = tab === 'bookings' ? (data.items as AdminBookingRecord[]) : []
  const payments = tab === 'payments' ? (data.items as AdminPaymentRecord[]) : []
  const wallets = tab === 'wallets' ? (data.items as AdminWalletRecord[]) : []

  return (
    <div className={`finance-list-wrap${loading ? ' is-reloading' : ''}`}>
      <div className="admin-finance-count-bar">
        <span>
          Menampilkan <strong>{data.items.length}</strong> dari <strong>{data.total}</strong> catatan · Halaman {data.page} dari {totalPages}
        </span>
      </div>

      {data.items.length === 0 ? (
        <AdminStateBox
          variant="empty"
          message={
            activeFilterCount > 0
              ? 'Tidak ada data keuangan yang cocok dengan pencarian atau filter tanggal saat ini.'
              : 'Belum ada data tercatat pada modul ini.'
          }
          action={
            activeFilterCount > 0 ? (
              <button type="button" className="button button-outline" onClick={onResetFilters}>
                <RotateCcw size={15} aria-hidden="true" /> Reset Filter
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Tampilan Tabel Desktop (Scannable & Tabular) */}
          <div className="panel admin-account-table-wrap finance-desktop-table">
            <div className="admin-table-scroll">
              {tab === 'bookings' && (
                <table className="admin-account-table finance-data-table">
                  <thead>
                    <tr>
                      <th>Tanggal & Jam</th>
                      <th>Kelas</th>
                      <th>Pelanggan</th>
                      <th>Sumber & Rincian</th>
                      <th className="finance-col-num">Harga Kelas</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <strong>{formatDate(row.localDate, { day: 'numeric', month: 'short', year: 'numeric' })}</strong>
                          <small>{dateTime(row.startsAt, timezone)}</small>
                        </td>
                        <td>
                          <strong>{row.title}</strong>
                          {row.orderId && <small>Order: {row.orderId}</small>}
                        </td>
                        <td>
                          <strong>{row.customerName}</strong>
                          <small>{row.customerEmail}</small>
                        </td>
                        <td>
                          <strong>{sourceLabel[row.source] ?? row.source}</strong>
                          {row.source === 'single' ? (
                            <small>
                              Dompet {money(row.walletReservedIdr)} · Gateway {money(row.gatewayDueIdr)}
                            </small>
                          ) : (
                            <small>{row.paymentStatus ? `Bayar: ${label(row.paymentStatus)}` : 'Via kuota/gratis'}</small>
                          )}
                        </td>
                        <td className="finance-col-num">
                          <strong className="finance-tabular">{money(row.priceIdr)}</strong>
                        </td>
                        <td>
                          <span
                            className={`tag ${row.status === 'confirmed' ? 'tag-green' : row.status === 'pending_payment' ? 'tag-gold' : 'tag-gray'}`}
                          >
                            {label(row.status)}
                          </span>
                          {row.cancellationOrigin && (
                            <small>Oleh {row.cancellationOrigin === 'studio' ? 'studio' : 'pelanggan'}</small>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {tab === 'payments' && (
                <table className="admin-account-table finance-data-table">
                  <thead>
                    <tr>
                      <th>Waktu & Order ID</th>
                      <th>Item & Kategori</th>
                      <th>Pelanggan</th>
                      <th>Status Midtrans</th>
                      <th className="finance-col-num">Nominal Kotor</th>
                      <th className="admin-account-action-head">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((row) => {
                      const needsReview = Boolean(row.needsFinanceReview)
                      const canSync = row.status === 'pending' || needsReview
                      const isSyncing = syncingOrderId === row.orderId
                      const title =
                        row.kind !== 'package'
                          ? row.classTitle || 'Transaksi'
                          : `Paket ${row.durationMonths ?? '-'} bulan`
                      const kindLabelText =
                        row.kind === 'class' ? 'Kelas' : row.kind === 'event' ? 'Event' : 'Paket'

                      return (
                        <tr key={row.id} className={needsReview ? 'finance-row-alert' : undefined}>
                          <td>
                            <strong className="finance-mono">{row.orderId}</strong>
                            <small>{dateTime(row.createdAt, timezone)}</small>
                          </td>
                          <td>
                            <strong>{title}</strong>
                            <small>{kindLabelText}</small>
                          </td>
                          <td>
                            <strong>{row.customerName}</strong>
                            <small>{row.customerEmail}</small>
                          </td>
                          <td>
                            <div className="finance-status-stack">
                              <span
                                className={`tag ${row.status === 'success' ? 'tag-green' : row.status === 'pending' ? 'tag-gold' : 'tag-gray'}`}
                              >
                                {label(row.status)}
                              </span>
                              {needsReview && (
                                <span className="tag tag-red" title={row.reviewNote || undefined}>
                                  <AlertTriangle size={12} aria-hidden="true" /> Perlu Tinjauan
                                </span>
                              )}
                            </div>
                            <small>Provider: {row.providerStatus ?? 'Menunggu'}</small>
                            {needsReview && row.reviewNote && (
                              <small className="finance-review-note">{row.reviewNote}</small>
                            )}
                          </td>
                          <td className="finance-col-num">
                            <strong className="finance-tabular">{money(row.grossAmountIdr)}</strong>
                          </td>
                          <td className="admin-account-action-cell">
                            {canSync ? (
                              <button
                                type="button"
                                className="button button-outline finance-row-action-btn"
                                disabled={syncingOrderId !== null}
                                onClick={() => onSyncPayment(row.orderId)}
                              >
                                <RefreshCw size={14} aria-hidden="true" />
                                {isSyncing ? 'Menyinkronkan...' : 'Cek Midtrans'}
                              </button>
                            ) : (
                              <small className="finance-muted">Tersinkron</small>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}

              {tab === 'wallets' && (
                <table className="admin-account-table finance-data-table">
                  <thead>
                    <tr>
                      <th>Pelanggan</th>
                      <th>Diperbarui Terakhir</th>
                      <th className="finance-col-num">Saldo Kredit Aktif</th>
                      <th className="admin-account-action-head">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wallets.map((row) => (
                      <tr key={row.customerId}>
                        <td>
                          <strong>{row.customerName}</strong>
                          <small>{row.customerEmail}</small>
                        </td>
                        <td>
                          <small>{dateTime(row.updatedAt, timezone)}</small>
                        </td>
                        <td className="finance-col-num">
                          <strong className={`finance-tabular${row.balanceIdr > 0 ? ' admin-finance-credit' : ''}`}>
                            {money(row.balanceIdr)}
                          </strong>
                        </td>
                        <td className="admin-account-action-cell">
                          <button
                            type="button"
                            className="button button-outline finance-row-action-btn"
                            onClick={() => {
                              setSelectedWallet(row)
                              setLedgerPage(1)
                            }}
                          >
                            <CreditCard size={15} aria-hidden="true" /> Buku Transaksi
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Tampilan Kartu Mobile (<= 767px, ramah layar 375px) */}
          <div className="admin-finance-list finance-mobile-cards">
            {bookings.map((row) => (
              <article className="panel admin-finance-record" key={row.id}>
                <div className="admin-finance-record-head">
                  <div>
                    <span className="eyebrow">
                      {formatDate(row.localDate, {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                    <h3>{row.title}</h3>
                    <p>
                      {row.customerName} · {row.customerEmail}
                    </p>
                  </div>
                  <span
                    className={`tag ${row.status === 'confirmed' ? 'tag-green' : row.status === 'pending_payment' ? 'tag-gold' : 'tag-gray'}`}
                  >
                    {label(row.status)}
                  </span>
                </div>
                <div className="admin-finance-details">
                  <span>{sourceLabel[row.source] ?? row.source}</span>
                  <span>{money(row.priceIdr)}</span>
                  <span>{dateTime(row.startsAt, timezone)}</span>
                  {row.source === 'single' && (
                    <span>
                      Saldo ditahan: {money(row.walletReservedIdr)} · Gateway: {money(row.gatewayDueIdr)}
                    </span>
                  )}
                  {row.orderId && <span>Order: {row.orderId}</span>}
                </div>
              </article>
            ))}

            {payments.map((row) => (
              <PaymentRecordCard
                key={row.id}
                row={row}
                timezone={timezone}
                syncingOrderId={syncingOrderId}
                onSync={onSyncPayment}
              />
            ))}

            {wallets.map((row) => (
              <article className="panel admin-finance-record admin-finance-wallet" key={row.customerId}>
                <div>
                  <span className="eyebrow">
                    <WalletCards size={14} aria-hidden="true" /> SALDO KELAS
                  </span>
                  <h3>{row.customerName}</h3>
                  <p>{row.customerEmail}</p>
                  <strong className="finance-tabular">{money(row.balanceIdr)}</strong>
                </div>
                <button
                  type="button"
                  className="button button-outline"
                  onClick={() => {
                    setSelectedWallet(row)
                    setLedgerPage(1)
                  }}
                >
                  <CreditCard size={15} aria-hidden="true" /> Buku Transaksi
                </button>
              </article>
            ))}
          </div>

          <div className="admin-finance-pagination">
            <button
              type="button"
              className="button button-outline"
              disabled={page <= 1}
              onClick={() => setPage((value) => value - 1)}
            >
              Sebelumnya
            </button>
            <span>
              Halaman {page} dari {totalPages}
            </span>
            <button
              type="button"
              className="button button-outline"
              disabled={page >= totalPages}
              onClick={() => setPage((value) => value + 1)}
            >
              Berikutnya
            </button>
          </div>
        </>
      )}
    </div>
  )
}
