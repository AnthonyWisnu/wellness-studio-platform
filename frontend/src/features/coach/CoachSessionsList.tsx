import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import type { CoachSession } from '../../shared/api'
import type { CoachFilterTab } from './types'
import { CoachSessionCard } from './CoachSessionCard'

const GROUPED_UPCOMING_PAGE_SIZE = 6
const FLAT_LIST_PAGE_SIZE = 9

function CoachPager({
  page,
  totalPages,
  totalItems,
  pageSize,
  noun,
  onPageChange,
}: {
  page: number
  totalPages: number
  totalItems: number
  pageSize: number
  noun: string
  onPageChange: (nextPage: number) => void
}) {
  if (totalPages <= 1) return null
  const start = (page - 1) * pageSize + 1
  const end = Math.min(totalItems, page * pageSize)

  return (
    <nav className="coach-pagination" aria-label={`Navigasi halaman ${noun}`}>
      <span className="coach-pagination-meta">
        Menampilkan <strong>{start}-{end}</strong> dari <strong>{totalItems}</strong> {noun}
      </span>
      <div className="coach-pagination-actions">
        <button
          type="button"
          className="button button-outline"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
          <span>Sebelumnya</span>
        </button>
        <span className="coach-pagination-page">
          Halaman {page} / {totalPages}
        </span>
        <button
          type="button"
          className="button button-outline"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          <span>Berikutnya</span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </nav>
  )
}

type Props = {
  sessions: CoachSession[]
  filteredSessions: CoachSession[]
  todaySessions: CoachSession[]
  nextSessions: CoachSession[]
  loading: boolean
  filterTab: CoachFilterTab
  date: string
  searchQuery: string
  todayStr: string
  todayCount: number
  upcomingCount: number
  completedCount: number
  timezone: string
  onSelectTab: (tab: CoachFilterTab) => void
  onChangeDate: (date: string) => void
  onChangeSearch: (query: string) => void
  onOpenSession: (session: CoachSession) => void
}

export function CoachSessionsList({
  sessions,
  filteredSessions,
  todaySessions,
  nextSessions,
  loading,
  filterTab,
  date,
  searchQuery,
  todayStr,
  todayCount,
  upcomingCount,
  completedCount,
  timezone,
  onSelectTab,
  onChangeDate,
  onChangeSearch,
  onOpenSession,
}: Props) {
  const listTopRef = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState(1)
  const showGrouped = !date && filterTab === 'upcoming'

  useEffect(() => {
    setPage(1)
  }, [filterTab, date, searchQuery])

  const nextTotalPages = Math.max(1, Math.ceil(nextSessions.length / GROUPED_UPCOMING_PAGE_SIZE))
  const safeNextPage = Math.min(page, nextTotalPages)
  const pagedNextSessions = useMemo(
    () =>
      nextSessions.slice(
        (safeNextPage - 1) * GROUPED_UPCOMING_PAGE_SIZE,
        safeNextPage * GROUPED_UPCOMING_PAGE_SIZE,
      ),
    [nextSessions, safeNextPage],
  )

  const listTotalPages = Math.max(1, Math.ceil(filteredSessions.length / FLAT_LIST_PAGE_SIZE))
  const safeListPage = Math.min(page, listTotalPages)
  const pagedFlatSessions = useMemo(
    () =>
      filteredSessions.slice(
        (safeListPage - 1) * FLAT_LIST_PAGE_SIZE,
        safeListPage * FLAT_LIST_PAGE_SIZE,
      ),
    [filteredSessions, safeListPage],
  )

  function handlePageChange(nextPage: number) {
    setPage(nextPage)
    listTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="coach-list-stack" ref={listTopRef}>
      <div className="coach-section-head">
        <div>
          <h2>Jadwal Mengajar & Presensi</h2>
          <p>Sesi hari ini dan berikutnya tampil di atas agar siap dipakai langsung dari ponsel di studio.</p>
        </div>
      </div>

      <div className="coach-toolbar">
        <div className="coach-tab-strip" role="tablist" aria-label="Filter jadwal mengajar">
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'upcoming' && !date}
            className={`coach-tab-btn${filterTab === 'upcoming' && !date ? ' is-active' : ''}`}
            onClick={() => onSelectTab('upcoming')}
          >
            Aktif & Mendatang ({upcomingCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'today' && !date}
            className={`coach-tab-btn${filterTab === 'today' && !date ? ' is-active' : ''}`}
            onClick={() => onSelectTab('today')}
          >
            Hari Ini ({todayCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'completed' && !date}
            className={`coach-tab-btn${filterTab === 'completed' && !date ? ' is-active' : ''}`}
            onClick={() => onSelectTab('completed')}
          >
            Riwayat ({completedCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'all' && !date}
            className={`coach-tab-btn${filterTab === 'all' && !date ? ' is-active' : ''}`}
            onClick={() => onSelectTab('all')}
          >
            Semua ({sessions.length})
          </button>
        </div>

        <div className="coach-filter-inputs">
          <div className="coach-search-field">
            <Search size={16} className="coach-search-icon" aria-hidden="true" />
            <input
              type="search"
              placeholder="Cari nama atau kategori kelas..."
              aria-label="Cari nama atau kategori kelas"
              value={searchQuery}
              onChange={(event) => onChangeSearch(event.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="coach-icon-clear"
                aria-label="Bersihkan pencarian kelas"
                onClick={() => onChangeSearch('')}
              >
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="coach-date-field">
            <input
              type="date"
              aria-label="Filter tanggal kelas"
              value={date}
              onChange={(event) => onChangeDate(event.target.value)}
            />
            {date && (
              <button
                type="button"
                className="coach-icon-clear"
                aria-label="Hapus filter tanggal"
                onClick={() => onChangeDate('')}
              >
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="coach-skeleton-list" role="status" aria-live="polite">
          <div className="coach-skeleton-card" />
          <div className="coach-skeleton-card" />
          <span className="sr-only">Memuat jadwal mengajar...</span>
        </div>
      ) : filteredSessions.length === 0 ? (
        <div className="panel coach-empty-box">
          <p>{date ? 'Tidak ada sesi mengajar pada tanggal yang dipilih.' : 'Tidak ada jadwal pada kategori ini.'}</p>
        </div>
      ) : showGrouped ? (
        <div className="coach-group-stack">
          {todaySessions.length > 0 && (
            <section className="coach-group-block">
              <h3 className="coach-group-title">Hari Ini & Sedang Berlangsung ({todaySessions.length})</h3>
              <div className="coach-card-grid">
                {todaySessions.map((session) => (
                  <CoachSessionCard
                    key={session.id}
                    session={session}
                    todayStr={todayStr}
                    timezone={timezone}
                    featured
                    onOpen={onOpenSession}
                  />
                ))}
              </div>
            </section>
          )}
          {nextSessions.length > 0 && (
            <section className="coach-group-block">
              <h3 className="coach-group-title">Sesi Berikutnya ({nextSessions.length})</h3>
              <div className="coach-card-grid">
                {pagedNextSessions.map((session) => (
                  <CoachSessionCard
                    key={session.id}
                    session={session}
                    todayStr={todayStr}
                    timezone={timezone}
                    onOpen={onOpenSession}
                  />
                ))}
              </div>
              <CoachPager
                page={safeNextPage}
                totalPages={nextTotalPages}
                totalItems={nextSessions.length}
                pageSize={GROUPED_UPCOMING_PAGE_SIZE}
                noun="sesi berikutnya"
                onPageChange={handlePageChange}
              />
            </section>
          )}
        </div>
      ) : (
        <>
          <div className="coach-card-grid">
            {pagedFlatSessions.map((session) => (
              <CoachSessionCard
                key={session.id}
                session={session}
                todayStr={todayStr}
                timezone={timezone}
                featured={session.localDate === todayStr}
                onOpen={onOpenSession}
              />
            ))}
          </div>
          <CoachPager
            page={safeListPage}
            totalPages={listTotalPages}
            totalItems={filteredSessions.length}
            pageSize={FLAT_LIST_PAGE_SIZE}
            noun="sesi"
            onPageChange={handlePageChange}
          />
        </>
      )}
    </div>
  )
}
