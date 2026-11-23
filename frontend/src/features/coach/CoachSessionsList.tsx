import { Search, X } from 'lucide-react'
import type { CoachSession } from '../../shared/api'
import type { CoachFilterTab } from './types'
import { CoachSessionCard } from './CoachSessionCard'

type Props = {
  sessions: CoachSession[]
  filteredSessions: CoachSession[]
  todaySessions: CoachSession[]
  nextSessions: CoachSession[]
  historySessions: CoachSession[]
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
  historySessions,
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
  const showGrouped = !date && (filterTab === 'upcoming' || filterTab === 'all')

  return (
    <div className="coach-list-stack">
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
                {nextSessions.map((session) => (
                  <CoachSessionCard
                    key={session.id}
                    session={session}
                    todayStr={todayStr}
                    timezone={timezone}
                    onOpen={onOpenSession}
                  />
                ))}
              </div>
            </section>
          )}
          {filterTab === 'all' && historySessions.length > 0 && (
            <section className="coach-group-block">
              <h3 className="coach-group-title">Riwayat Sesi ({historySessions.length})</h3>
              <div className="coach-card-grid">
                {historySessions.map((session) => (
                  <CoachSessionCard
                    key={session.id}
                    session={session}
                    todayStr={todayStr}
                    timezone={timezone}
                    onOpen={onOpenSession}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="coach-card-grid">
          {filteredSessions.map((session) => (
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
      )}
    </div>
  )
}
