import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowLeft, CalendarDays, Clock, ShieldCheck, UserCheck, UsersRound } from 'lucide-react'
import type { CoachParticipants, CoachSession } from '../../shared/api'
import { formatDate, localDateTime } from '../../shared/format'
import { filterCoachParticipants, type CoachParticipantFilter } from './coach-schedule.utils'
import { CoachParticipantFilters } from './CoachParticipantFilters'
import { CoachParticipantRow } from './CoachParticipantRow'

type Props = {
  session: CoachSession
  details: CoachParticipants | null
  loading: boolean
  timezone: string
  canMark: boolean
  busy: boolean
  onBack: () => void
  onMark: (customerId: string, present: boolean) => void
  onMarkAllPresent: () => void
}

export function CoachSessionDetail({
  session,
  details,
  loading,
  timezone,
  canMark,
  busy,
  onBack,
  onMark,
  onMarkAllPresent,
}: Props) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<CoachParticipantFilter>('all')

  useEffect(() => {
    setSearch('')
    setFilter('all')
  }, [session.id])

  const participants = useMemo(() => details?.participants ?? [], [details])
  const presentCount = participants.filter((p) => p.present === true).length
  const absentCount = participants.filter((p) => p.present === false).length
  const unrecordedCount = participants.filter((p) => p.present === null).length
  const lobbyCount = participants.filter((p) => Boolean(p.lobbyCheckedIn)).length
  const healthCount = participants.filter((p) => Boolean(p.healthNote)).length
  const recordedPct = participants.length
    ? Math.round(((presentCount + absentCount) / participants.length) * 100)
    : 0

  const filtered = useMemo(
    () => filterCoachParticipants(participants, search, filter),
    [participants, search, filter],
  )

  return (
    <div className="coach-detail-stack">
      <div className="coach-back-row">
        <button type="button" className="button button-outline coach-back-btn" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" /> Kembali ke Jadwal
        </button>
      </div>

      <section className="panel coach-detail-hero">
        <div className="coach-detail-head">
          <span className="eyebrow">SESI KELAS · {session.category?.toUpperCase() || 'KELAS'}</span>
          <h2>{session.title}</h2>
          <div className="coach-meta-line">
            <span>
              <CalendarDays size={14} aria-hidden="true" />
              {formatDate(session.localDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
            <span>
              <Clock size={14} aria-hidden="true" />
              {localDateTime(session.startsAt, timezone)}
            </span>
            <span>
              <UsersRound size={14} aria-hidden="true" />
              {details ? participants.length : session.participantCount} / {session.capacity} peserta
            </span>
          </div>
        </div>

        <div className="coach-progress-wrap">
          <div className="coach-progress-head">
            <span>Progres pencatatan presensi</span>
            <strong>
              {presentCount + absentCount} / {participants.length} ({recordedPct}%)
            </strong>
          </div>
          <div className="coach-progress-track" aria-hidden="true">
            <div className="coach-progress-fill" style={{ width: `${recordedPct}%` }} />
          </div>
        </div>

        <div className="coach-stat-grid">
          <div className="coach-stat-box">
            <span>Tiba di lobi</span>
            <strong>{lobbyCount}</strong>
          </div>
          <div className="coach-stat-box is-success">
            <span>Hadir</span>
            <strong>{presentCount}</strong>
          </div>
          <div className="coach-stat-box is-warning">
            <span>Belum dicatat</span>
            <strong>{unrecordedCount}</strong>
          </div>
          <div className="coach-stat-box">
            <span>Tidak hadir</span>
            <strong>{absentCount}</strong>
          </div>
        </div>

        {healthCount > 0 && (
          <button
            type="button"
            className="coach-health-banner"
            onClick={() => setFilter((prev) => (prev === 'health' ? 'all' : 'health'))}
          >
            <AlertTriangle size={18} aria-hidden="true" />
            <div>
              <strong>{healthCount} peserta memiliki catatan medis</strong>
              <p>Ketuk untuk menyaring peserta dengan catatan medis sebelum kelas dimulai.</p>
            </div>
          </button>
        )}

        {canMark && participants.length > 0 && (
          <div className="coach-bulk-bar">
            <button
              type="button"
              className="button button-primary coach-bulk-btn"
              disabled={busy || unrecordedCount === 0}
              onClick={onMarkAllPresent}
            >
              <UserCheck size={16} aria-hidden="true" />
              Tandai belum dicatat hadir ({unrecordedCount})
            </button>
            <span className="coach-window-note">
              <ShieldCheck size={15} aria-hidden="true" />
              Catatan medis dibuka 60 menit sebelum kelas dimulai; presensi aktif sampai 24 jam setelah selesai.
            </span>
          </div>
        )}
      </section>

      <section className="panel coach-roster-panel">
        <div className="coach-roster-header">
          <h3>Daftar Peserta ({filtered.length})</h3>
        </div>

        {!loading && participants.length > 0 && (
          <CoachParticipantFilters
            search={search}
            filter={filter}
            totalCount={participants.length}
            pendingCount={unrecordedCount}
            lobbyCount={lobbyCount}
            healthCount={healthCount}
            onSearchChange={setSearch}
            onFilterChange={setFilter}
          />
        )}

        {loading || !details ? (
          <div className="coach-skeleton-list" role="status" aria-live="polite">
            <div className="coach-skeleton-card" />
            <div className="coach-skeleton-card" />
            <div className="coach-skeleton-card" />
            <span className="sr-only">Memuat daftar peserta...</span>
          </div>
        ) : filtered.length > 0 ? (
          <div className="coach-roster-list">
            {filtered.map((person) => (
              <CoachParticipantRow
                key={person.bookingId}
                person={person}
                canMark={canMark}
                busy={busy}
                onMark={onMark}
              />
            ))}
          </div>
        ) : participants.length > 0 ? (
          <div className="coach-empty-box">
            <p>Tidak ada peserta yang cocok dengan pencarian atau filter aktif.</p>
            <button
              type="button"
              className="button button-outline"
              onClick={() => {
                setSearch('')
                setFilter('all')
              }}
            >
              Tampilkan semua peserta
            </button>
          </div>
        ) : (
          <div className="coach-empty-box">
            <p>Belum ada peserta terkonfirmasi untuk sesi kelas ini.</p>
          </div>
        )}

        {!canMark && (
          <p className="coach-window-note" style={{ marginTop: '16px' }}>
            <ShieldCheck size={15} aria-hidden="true" />
            Tombol presensi dapat digunakan mulai saat kelas berlangsung hingga 24 jam setelah selesai.
          </p>
        )}
      </section>
    </div>
  )
}
