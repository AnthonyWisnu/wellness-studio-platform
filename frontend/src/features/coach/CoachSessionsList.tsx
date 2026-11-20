import { Search, X } from 'lucide-react'
import type { CoachSession } from '../../shared/api'
import type { CoachFilterTab } from './types'
import { CoachSessionCard } from './CoachSessionCard'

type Props = {
  sessions: CoachSession[]
  filteredSessions: CoachSession[]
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
  return (
    <div className="live-coach-list-view">
      <div className="live-section-head">
        <div>
          <h2>Kelas yang Anda ajar</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: '0.88rem' }}>
            Pilih sesi kelas untuk melihat daftar murid, catatan medis khusus, dan mencatat absensi.
          </p>
        </div>
      </div>

      <div className="live-coach-filter-bar" style={{ marginTop: '16px' }}>
        <div className="live-coach-tabs">
          <button
            type="button"
            className={`live-coach-tab-btn ${filterTab === 'all' && !date ? 'active' : ''}`}
            onClick={() => onSelectTab('all')}
          >
            Semua ({sessions.length})
          </button>
          <button
            type="button"
            className={`live-coach-tab-btn ${filterTab === 'today' && !date ? 'active' : ''}`}
            onClick={() => onSelectTab('today')}
          >
            Hari Ini ({todayCount})
          </button>
          <button
            type="button"
            className={`live-coach-tab-btn ${filterTab === 'upcoming' && !date ? 'active' : ''}`}
            onClick={() => onSelectTab('upcoming')}
          >
            Mendatang ({upcomingCount})
          </button>
          <button
            type="button"
            className={`live-coach-tab-btn ${filterTab === 'completed' && !date ? 'active' : ''}`}
            onClick={() => onSelectTab('completed')}
          >
            Selesai ({completedCount})
          </button>
        </div>

        <div className="live-coach-search-date-row">
          <div className="live-coach-search-box">
            <Search size={14} style={{ color: 'var(--muted)' }} />
            <input
              type="text"
              placeholder="Cari nama kelas..."
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--muted)' }}
                onClick={() => onChangeSearch('')}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <label className="live-coach-filter">
            Cari kelas pada tanggal tertentu
            <div className="live-date-input-wrap">
              <input type="date" value={date} onChange={(e) => onChangeDate(e.target.value)} />
              {date && (
                <button
                  type="button"
                  className="live-clear-date-btn"
                  onClick={() => onChangeDate('')}
                  title="Hapus filter tanggal"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </label>
        </div>
      </div>

      <div className="live-coach-card-grid">
        {filteredSessions.length ? (
          filteredSessions.map((session) => (
            <CoachSessionCard
              key={session.id}
              session={session}
              todayStr={todayStr}
              timezone={timezone}
              onOpen={onOpenSession}
            />
          ))
        ) : (
          <div className="panel" style={{ gridColumn: '1 / -1', padding: '40px 20px', textAlign: 'center' }}>
            <p style={{ margin: 0, color: 'var(--muted)' }}>
              {date ? 'Tidak ada kelas pada tanggal yang dipilih.' : 'Tidak ada kelas dalam kategori ini.'}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
