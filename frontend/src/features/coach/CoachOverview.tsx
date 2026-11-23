import { CalendarDays, ChevronRight, Clock, MapPin, Tent, UsersRound } from 'lucide-react'
import type { CoachSession } from '../../shared/api'
import { formatDate, localDateTime } from '../../shared/format'
import { safeHttpsUrl } from '../../shared/url'
import { isSessionOngoing } from './coach-schedule.utils'
import type { CoachCommunityEvent, CoachSummary } from './types'

type Props = {
  summary: CoachSummary | null
  coachEvents: CoachCommunityEvent[]
  loadingSummary: boolean
  loadingEvents: boolean
  todayStr: string
  timezone: string
  go: (path: string) => void
  onOpenSession: (session: CoachSession) => void
}

export function CoachOverview({
  summary,
  coachEvents,
  loadingSummary,
  loadingEvents,
  todayStr,
  timezone,
  go,
  onOpenSession,
}: Props) {
  const nextSession = summary?.sessions[0] ?? null
  const upcomingRest = summary?.sessions.slice(1, 4) ?? []
  const highlightEvent = coachEvents[0] ?? null

  return (
    <div className="coach-overview-stack">
      <section className="panel coach-next-hero">
        <div className="coach-section-head">
          <div>
            <span className="eyebrow">FOKUS MENGAJAR</span>
            <h2>Sesi Hari Ini & Berikutnya</h2>
          </div>
          <button
            type="button"
            className="button button-outline coach-head-action"
            onClick={() => go('/dashboard/attendance')}
          >
            Semua Jadwal & Presensi
          </button>
        </div>

        {loadingSummary ? (
          <div className="coach-skeleton-card" role="status" aria-live="polite">
            <span className="sr-only">Memuat ringkasan jadwal...</span>
          </div>
        ) : nextSession ? (
          <article className="coach-spotlight-card">
            <div className="coach-spotlight-info">
              <div className="coach-spotlight-badges">
                <span className={`coach-pill ${isSessionOngoing(nextSession) ? 'is-live' : 'is-primary'}`}>
                  {isSessionOngoing(nextSession)
                    ? 'Sedang berlangsung'
                    : nextSession.localDate === todayStr
                      ? 'Hari ini'
                      : 'Sesi berikutnya'}
                </span>
                <span className="coach-pill is-neutral">{nextSession.category}</span>
              </div>
              <h3>{nextSession.title}</h3>
              <div className="coach-meta-line">
                <span>
                  <CalendarDays size={14} aria-hidden="true" />
                  {formatDate(nextSession.localDate, { weekday: 'long', day: 'numeric', month: 'long' })}
                </span>
                <span>
                  <Clock size={14} aria-hidden="true" />
                  {localDateTime(nextSession.startsAt, timezone)}
                </span>
                <span>
                  <UsersRound size={14} aria-hidden="true" />
                  {nextSession.participantCount} / {nextSession.capacity} peserta
                </span>
              </div>
            </div>
            <button
              type="button"
              className="button button-primary coach-spotlight-cta"
              onClick={() => {
                onOpenSession(nextSession)
                go('/dashboard/attendance')
              }}
            >
              <span>Buka Daftar Peserta</span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </article>
        ) : (
          <div className="coach-empty-box">
            <p>Belum ada sesi mengajar terjadwal dalam waktu dekat.</p>
          </div>
        )}

        {upcomingRest.length > 0 && (
          <div className="coach-upcoming-strip">
            {upcomingRest.map((session) => (
              <button
                type="button"
                key={session.id}
                className="coach-mini-session"
                onClick={() => {
                  onOpenSession(session)
                  go('/dashboard/attendance')
                }}
              >
                <div>
                  <span className="coach-mini-date">
                    {formatDate(session.localDate, { weekday: 'short', day: 'numeric', month: 'short' })}
                  </span>
                  <strong>{session.title}</strong>
                  <small>
                    {localDateTime(session.startsAt, timezone)} · {session.participantCount} peserta
                  </small>
                </div>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="coach-kpi-strip">
        <div className="panel coach-kpi-card">
          <span className="eyebrow">SESI MENDATANG</span>
          <strong>{summary?.upcomingCount ?? 0}</strong>
          <small>Kelas terjadwal aktif</small>
        </div>
        <div className="panel coach-kpi-card">
          <span className="eyebrow">PESERTA TERDAFTAR</span>
          <strong>{summary?.participantCount ?? 0}</strong>
          <small>Di sesi mendatang Anda</small>
        </div>
        <div className="panel coach-kpi-card">
          <span className="eyebrow">KELAS SELESAI</span>
          <strong>{summary?.completedCount ?? 0}</strong>
          <small>Sesi telah dilaksanakan</small>
        </div>
        <div className="panel coach-kpi-card is-accent">
          <span className="eyebrow">TOTAL HADIR</span>
          <strong>{summary?.attendedCount ?? 0}</strong>
          <small>Akumulasi presensi matras</small>
        </div>
      </div>

      <section className="panel coach-event-highlight">
        <div className="coach-section-head">
          <div>
            <h2>Event Komunitas Luar Studio</h2>
            <p>Agenda gathering terdekat yang Anda pandu.</p>
          </div>
          <button
            type="button"
            className="button button-outline coach-head-action"
            onClick={() => go('/dashboard/events')}
          >
            Semua Event
          </button>
        </div>

        {loadingEvents ? (
          <div className="coach-skeleton-card" />
        ) : highlightEvent ? (
          <article className="coach-event-card">
            <div className="coach-event-info">
              <span className="eyebrow">
                {highlightEvent.localDate
                  ? formatDate(highlightEvent.localDate, { weekday: 'long', day: 'numeric', month: 'long' })
                  : 'Tanggal menyusul'}{' '}
                · {highlightEvent.startTime} - {highlightEvent.endTime}
              </span>
              <h3>{highlightEvent.title}</h3>
              <p className="coach-event-sub">
                {highlightEvent.activityTitle} ({highlightEvent.activityCategory})
              </p>
              <p className="coach-event-meta">
                Lokasi: <strong>{highlightEvent.locationName}</strong> · {highlightEvent.registeredCount}/
                {highlightEvent.capacity} peserta
              </p>
            </div>
            <div className="coach-event-actions">
              <a
                href={
                  safeHttpsUrl(highlightEvent.locationMapsUrl) ??
                  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${highlightEvent.locationName} ${highlightEvent.locationAddress}`)}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="button button-outline"
              >
                <MapPin size={15} aria-hidden="true" /> Peta
              </a>
              <button type="button" className="button button-primary" onClick={() => go('/dashboard/events')}>
                Detail Event
              </button>
            </div>
          </article>
        ) : (
          <div className="coach-empty-box">
            <Tent size={26} aria-hidden="true" />
            <p>Belum ada penugasan event luar studio yang aktif.</p>
          </div>
        )}
      </section>
    </div>
  )
}
