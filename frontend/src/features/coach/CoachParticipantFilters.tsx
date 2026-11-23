import { AlertTriangle, CheckCircle2, Clock, Search, X } from 'lucide-react'
import type { CoachParticipantFilter } from './coach-schedule.utils'

type Props = {
  search: string
  filter: CoachParticipantFilter
  totalCount: number
  pendingCount: number
  lobbyCount: number
  healthCount: number
  onSearchChange: (value: string) => void
  onFilterChange: (next: CoachParticipantFilter) => void
}

export function CoachParticipantFilters({
  search,
  filter,
  totalCount,
  pendingCount,
  lobbyCount,
  healthCount,
  onSearchChange,
  onFilterChange,
}: Props) {
  return (
    <div className="coach-roster-controls">
      <div className="coach-search-field">
        <Search size={16} className="coach-search-icon" aria-hidden="true" />
        <input
          type="search"
          placeholder="Cari nama peserta atau nomor loker..."
          aria-label="Cari nama peserta atau nomor loker"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
        />
        {search && (
          <button
            type="button"
            className="coach-icon-clear"
            aria-label="Hapus pencarian peserta"
            onClick={() => onSearchChange('')}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="coach-chip-bar" role="tablist" aria-label="Filter daftar peserta">
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'all'}
          className={`coach-chip${filter === 'all' ? ' is-active' : ''}`}
          onClick={() => onFilterChange('all')}
        >
          Semua ({totalCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'pending'}
          className={`coach-chip${filter === 'pending' ? ' is-active' : ''}`}
          onClick={() => onFilterChange('pending')}
        >
          <Clock size={14} aria-hidden="true" /> Belum dicatat ({pendingCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'lobby'}
          className={`coach-chip${filter === 'lobby' ? ' is-active' : ''}`}
          onClick={() => onFilterChange('lobby')}
        >
          <CheckCircle2 size={14} aria-hidden="true" /> Tiba di lobi ({lobbyCount})
        </button>
        {healthCount > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'health'}
            className={`coach-chip coach-chip--alert${filter === 'health' ? ' is-active' : ''}`}
            onClick={() => onFilterChange('health')}
          >
            <AlertTriangle size={14} aria-hidden="true" /> Catatan medis ({healthCount})
          </button>
        )}
      </div>
    </div>
  )
}
