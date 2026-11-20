import { ChevronRight, Clock, UserCheck, UsersRound } from 'lucide-react'
import type { CoachSession } from '../../shared/api'
import { formatDate, levelName, localDateTime } from '../../shared/format'

type Props = {
  session: CoachSession
  todayStr: string
  timezone: string
  onOpen: (session: CoachSession) => void
}

export function CoachSessionCard({ session, todayStr, timezone, onOpen }: Props) {
  const isToday = session.localDate === todayStr
  const now = Date.now()
  const isEnded = new Date(session.endsAt).getTime() < now
  const isOngoing = now >= new Date(session.startsAt).getTime() && now <= new Date(session.endsAt).getTime()

  const statusTone =
    session.status === 'cancelled'
      ? 'seg-red'
      : isOngoing
        ? 'seg-green'
        : isEnded
          ? 'seg-ink'
          : 'seg-teal'

  const statusLabel =
    session.status === 'cancelled'
      ? 'Dibatalkan'
      : isOngoing
        ? 'Berlangsung'
        : isEnded
          ? 'Selesai'
          : 'Terjadwal'

  const levelTone =
    session.level === 'beginner' ? 'seg-blue' : session.level === 'intermediate_1' ? 'seg-teal' : 'seg-violet'

  return (
    <article className="live-coach-card">
      <div className="live-coach-card-top">
        <div className="saas-split-badge">
          <span className={`saas-split-segment ${isToday ? 'seg-blue' : 'seg-slate'}`}>
            {isToday
              ? 'HARI INI'
              : formatDate(session.localDate, { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase()}
          </span>
          <span className={`saas-split-segment ${statusTone}`}>{statusLabel}</span>
        </div>
      </div>

      <div className="live-coach-card-body">
        <div className="saas-split-badge" style={{ marginBottom: '10px' }}>
          <span className="saas-split-segment seg-ink">{session.category.toUpperCase()}</span>
          <span className={`saas-split-segment ${levelTone}`}>{levelName(session.level)}</span>
        </div>
        <h3>{session.title}</h3>
        <div className="live-coach-card-meta">
          <span>
            <Clock size={13} /> {localDateTime(session.startsAt, timezone)}
          </span>
          <span>
            <UsersRound size={13} /> {session.participantCount} / {session.capacity} murid terdaftar
          </span>
          {session.participantCount > 0 && (
            <span>
              <UserCheck size={13} />{' '}
              {session.attendedCount && session.attendedCount > 0
                ? `${session.attendedCount} / ${session.participantCount} hadir`
                : 'Belum ada presensi'}
            </span>
          )}
        </div>
      </div>

      <div className="live-coach-card-footer">
        <button type="button" className="button button-primary full-width" onClick={() => onOpen(session)}>
          Buka Kelas & Absensi <ChevronRight size={15} />
        </button>
      </div>
    </article>
  )
}
