import { ArrowRight, CalendarDays, UserRound, UsersRound } from 'lucide-react'
import type { Session } from '../../shared/api'
import { formatDate, levelName, localTime, money } from '../../shared/format'

function levelSegmentClass(level: string) {
  return level === 'beginner'
    ? 'seg-blue'
    : level === 'intermediate_1'
      ? 'seg-teal'
      : 'seg-violet'
}

export function SessionCard({
  session,
  timezone,
  openBooking,
  compact = false,
}: {
  session: Session
  timezone: string
  openBooking: (session: Session) => void
  compact?: boolean
}) {
  return (
    <tr className={`zeira-session-card${compact ? ' zeira-session-compact' : ''}`}>
      <td className="zeira-session-time-td">
        <div className="zeira-session-time">
          <strong>{localTime(session.startsAt, timezone)}</strong>
          <span>
            <CalendarDays size={14} />{' '}
            {formatDate(session.localDate, { weekday: 'long', day: 'numeric', month: 'short' })}
          </span>
        </div>
      </td>
      <td className="zeira-session-detail-td">
        <div className="zeira-session-detail">
          <div className="saas-split-badge">
            <span className="saas-split-segment seg-ink">{session.category}</span>
            <span className={`saas-split-segment ${levelSegmentClass(session.level)}`}>
              {levelName(session.level)}
            </span>
          </div>
          <h3>{session.title}</h3>
          <div className="zeira-session-meta">
            <span>
              <UserRound size={15} /> {session.coachName}
            </span>
            <span className="zeira-meta-divider" aria-hidden="true">|</span>
            <span>
              <UsersRound size={15} />{' '}
              {session.seatsLeft > 0 ? `${session.seatsLeft} kursi tersedia` : 'Kelas penuh'}
            </span>
          </div>
        </div>
      </td>
      <td className="zeira-session-action-td">
        <div className="zeira-session-action">
          <strong>{session.singlePriceIdr === 0 ? 'Gratis' : money(session.singlePriceIdr)}</strong>
          <button disabled={session.seatsLeft === 0} onClick={() => openBooking(session)}>
            {session.seatsLeft === 0 ? 'Kelas Penuh' : 'Pesan Kelas'} <ArrowRight size={15} />
          </button>
        </div>
      </td>
    </tr>
  )
}
