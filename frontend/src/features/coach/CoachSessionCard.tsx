import { ChevronRight, Clock, UserCheck, UsersRound } from 'lucide-react'
import type { CoachSession } from '../../shared/api'
import { formatDate, levelName, localDateTime } from '../../shared/format'
import { isSessionHistory, isSessionOngoing } from './coach-schedule.utils'

type Props = {
  session: CoachSession
  todayStr: string
  timezone: string
  featured?: boolean
  onOpen: (session: CoachSession) => void
}

export function CoachSessionCard({ session, todayStr, timezone, featured = false, onOpen }: Props) {
  const isToday = session.localDate === todayStr
  const ongoing = isSessionOngoing(session)
  const ended = isSessionHistory(session)

  const statusTone =
    session.status === 'cancelled'
      ? 'seg-red'
      : ongoing
        ? 'seg-green'
        : ended
          ? 'seg-ink'
          : 'seg-teal'

  const statusLabel =
    session.status === 'cancelled'
      ? 'Dibatalkan'
      : ongoing
        ? 'Sedang berlangsung'
        : ended
          ? 'Selesai'
          : 'Terjadwal'

  const levelTone =
    session.level === 'beginner'
      ? 'seg-blue'
      : session.level === 'intermediate_1'
        ? 'seg-teal'
        : 'seg-violet'

  return (
    <article className={`coach-session-card${featured ? ' is-featured' : ''}`}>
      <div className="coach-session-badges">
        <div className="saas-split-badge">
          <span className={`saas-split-segment ${isToday ? 'seg-blue' : 'seg-slate'}`}>
            {isToday
              ? 'HARI INI'
              : formatDate(session.localDate, { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase()}
          </span>
          <span className={`saas-split-segment ${statusTone}`}>{statusLabel}</span>
        </div>
        <div className="saas-split-badge">
          <span className="saas-split-segment seg-ink">{session.category.toUpperCase()}</span>
          <span className={`saas-split-segment ${levelTone}`}>{levelName(session.level)}</span>
        </div>
      </div>

      <div className="coach-session-body">
        <h3>{session.title}</h3>
        <div className="coach-session-meta">
          <span>
            <Clock size={14} aria-hidden="true" /> {localDateTime(session.startsAt, timezone)}
          </span>
          <span>
            <UsersRound size={14} aria-hidden="true" /> {session.participantCount} / {session.capacity} peserta
          </span>
          {session.participantCount > 0 && (
            <span>
              <UserCheck size={14} aria-hidden="true" />{' '}
              {session.attendedCount && session.attendedCount > 0
                ? `${session.attendedCount} / ${session.participantCount} hadir`
                : 'Presensi belum tercatat'}
            </span>
          )}
        </div>
      </div>

      <button
        type="button"
        className="button button-primary coach-session-cta"
        onClick={() => onOpen(session)}
      >
        <span>{ongoing ? 'Catat Presensi Sekarang' : 'Buka Peserta & Presensi'}</span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </article>
  )
}
