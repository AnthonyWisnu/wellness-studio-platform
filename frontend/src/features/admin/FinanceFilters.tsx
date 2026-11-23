import type { Dispatch, FormEvent, SetStateAction } from 'react'
import { RotateCcw, Search } from 'lucide-react'
import { label } from './finance-format'
import type { Tab } from './finance-types'

type Props = {
  tab: Tab
  timezone: string
  search: string
  setSearch: Dispatch<SetStateAction<string>>
  status: string
  setStatus: Dispatch<SetStateAction<string>>
  kind: string
  setKind: Dispatch<SetStateAction<string>>
  needsReview: string
  setNeedsReview: Dispatch<SetStateAction<string>>
  from: string
  setFrom: Dispatch<SetStateAction<string>>
  to: string
  setTo: Dispatch<SetStateAction<string>>
  setPage: Dispatch<SetStateAction<number>>
  activeFilterCount: number
  onReset: () => void
  searchNow: (event: FormEvent<HTMLFormElement>) => void
}

function localDateYmd(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export function FinanceFilters({
  tab,
  timezone,
  search,
  setSearch,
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
  setPage,
  activeFilterCount,
  onReset,
  searchNow,
}: Props) {
  const today = localDateYmd(new Date(), timezone)
  const sevenDaysAgo = localDateYmd(new Date(Date.now() - 6 * 86_400_000), timezone)
  const monthStart = `${today.slice(0, 7)}-01`

  const isToday = from === today && to === today
  const is7Days = from === sevenDaysAgo && to === today
  const isMonth = from === monthStart && to === today
  const isAllDates = !from && !to

  function applyPreset(nextFrom: string, nextTo: string) {
    setFrom(nextFrom)
    setTo(nextTo)
    setPage(1)
  }

  return (
    <form className="panel live-form admin-finance-filters" onSubmit={searchNow}>
      {tab !== 'wallets' && (
        <div className="finance-date-presets" role="group" aria-label="Preset rentang tanggal">
          <span className="finance-preset-label">Periode Cepat:</span>
          <button
            type="button"
            className={`finance-preset-chip${isAllDates ? ' is-active' : ''}`}
            onClick={() => applyPreset('', '')}
          >
            Semua Tanggal
          </button>
          <button
            type="button"
            className={`finance-preset-chip${isToday ? ' is-active' : ''}`}
            onClick={() => applyPreset(today, today)}
          >
            Hari Ini
          </button>
          <button
            type="button"
            className={`finance-preset-chip${is7Days ? ' is-active' : ''}`}
            onClick={() => applyPreset(sevenDaysAgo, today)}
          >
            7 Hari Terakhir
          </button>
          <button
            type="button"
            className={`finance-preset-chip${isMonth ? ' is-active' : ''}`}
            onClick={() => applyPreset(monthStart, today)}
          >
            Bulan Ini
          </button>
        </div>
      )}

      <div
        className={`admin-finance-filter-grid${
          tab === 'wallets' ? ' is-compact' : tab === 'bookings' ? ' is-four' : ''
        }`}
      >
        <label>
          Cari {tab === 'payments' ? 'pelanggan, email, atau order ID' : tab === 'bookings' ? 'pelanggan, email, atau order ID' : 'nama atau email pelanggan'}
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Ketik nama, email, atau kode..."
          />
        </label>
        {tab !== 'wallets' && (
          <>
            <label>
              Status
              <select
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value)
                  setPage(1)
                }}
              >
                <option value="">Semua status</option>
                {(tab === 'bookings'
                  ? ['pending_payment', 'confirmed', 'cancelled', 'expired']
                  : ['pending', 'success', 'failed', 'expired']
                ).map((value) => (
                  <option key={value} value={value}>
                    {label(value)}
                  </option>
                ))}
              </select>
            </label>
            {tab === 'payments' && (
              <>
                <label>
                  Jenis Pembayaran
                  <select
                    value={kind}
                    onChange={(event) => {
                      setKind(event.target.value)
                      setPage(1)
                    }}
                  >
                    <option value="">Semua jenis</option>
                    <option value="class">Kelas</option>
                    <option value="package">Paket</option>
                    <option value="event">Event</option>
                  </select>
                </label>
                <label>
                  Tinjauan Keuangan
                  <select
                    value={needsReview}
                    onChange={(event) => {
                      setNeedsReview(event.target.value)
                      setPage(1)
                    }}
                  >
                    <option value="">Semua transaksi</option>
                    <option value="true">Perlu tinjauan (dispute/refund)</option>
                    <option value="false">Normal tanpa tinjauan</option>
                  </select>
                </label>
              </>
            )}
            <label>
              {tab === 'bookings' ? 'Tanggal Kelas Dari' : 'Tanggal Transaksi Dari'}
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(event) => {
                  setFrom(event.target.value)
                  setPage(1)
                }}
              />
            </label>
            <label>
              Sampai Tanggal
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(event) => {
                  setTo(event.target.value)
                  setPage(1)
                }}
              />
            </label>
          </>
        )}
      </div>

      <div className="finance-filter-actions">
        <button type="submit" className="button button-primary">
          <Search size={15} aria-hidden="true" /> Terapkan Pencarian
        </button>
        {(activeFilterCount > 0 || search.trim()) && (
          <button type="button" className="button button-outline" onClick={onReset}>
            <RotateCcw size={15} aria-hidden="true" /> Reset Filter
          </button>
        )}
      </div>
    </form>
  )
}
