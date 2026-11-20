import { MapPin, Tent } from 'lucide-react'
import type { CoachSession } from '../../shared/api'
import { formatDate, localDateTime } from '../../shared/format'
import { safeHttpsUrl } from '../../shared/url'
import type { CoachCommunityEvent, CoachSummary } from './types'

type Props = {
  summary: CoachSummary | null
  coachEvents: CoachCommunityEvent[]
  timezone: string
  go: (path: string) => void
  onOpenSession: (session: CoachSession) => void
}

export function CoachOverview({ summary, coachEvents, timezone, go, onOpenSession }: Props) {
  const highlightEvent = coachEvents[0]

  return (
    <>
      <div className="live-stats">
        <div className="panel">
          <span className="eyebrow">KELAS DITUGASKAN</span>
          <h2>{summary?.assignedCount ?? '-'}</h2>
          <p>Sesi dalam daftar kelas Anda.</p>
        </div>
        <div className="panel">
          <span className="eyebrow">SESI MENDATANG</span>
          <h2>{summary?.upcomingCount ?? '-'}</h2>
          <p>Kelas yang belum dimulai.</p>
        </div>
        <div className="panel">
          <span className="eyebrow">KELAS SELESAI</span>
          <h2>{summary?.completedCount ?? 0}</h2>
          <p>Sesi kelas yang telah tuntas.</p>
        </div>
        <div className="panel" style={{ borderLeft: '4px solid var(--color-primary)' }}>
          <span className="eyebrow" style={{ color: 'var(--color-primary)' }}>TOTAL MURID HADIR</span>
          <h2 style={{ color: 'var(--color-ink)' }}>{summary?.attendedCount ?? 0}</h2>
          <p>Akumulasi presensi di atas matras.</p>
        </div>
      </div>

      <div className="live-section-head">
        <div>
          <h2>Sesi Mengajar Terdekat</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: '0.88rem' }}>
            Fokus jadwal kelas studio yang perlu Anda ampu segera.
          </p>
        </div>
        <button className="button button-outline" onClick={() => go('/dashboard/attendance')}>
          Buka Semua Jadwal & Absensi
        </button>
      </div>

      <div className="live-booking-list">
        {summary?.sessions.slice(0, 2).map((session) => (
          <article className="panel live-booking" key={session.id}>
            <div>
              <span className="eyebrow">
                {formatDate(session.localDate, { weekday: 'long', day: 'numeric', month: 'long' })}
              </span>
              <h3>{session.title}</h3>
              <p>
                {localDateTime(session.startsAt, timezone)} · {session.participantCount} peserta
              </p>
            </div>
            <button
              className="button button-primary"
              onClick={() => {
                onOpenSession(session)
                go('/dashboard/attendance')
              }}
            >
              Buka Kelas & Absensi
            </button>
          </article>
        ))}
        {summary && !summary.sessions.length && (
          <div className="panel">
            <p>Belum ada kelas mendatang yang ditugaskan.</p>
          </div>
        )}
      </div>

      <div className="live-section-head" style={{ marginTop: '28px' }}>
        <div>
          <h2>Sorotan Event Luar Studio</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: '0.88rem' }}>
            Agenda gathering komunitas studio terdekat yang Anda pandu.
          </p>
        </div>
        <button className="button button-outline" onClick={() => go('/dashboard/events')}>
          Lihat di Menu Event Komunitas
        </button>
      </div>

      {highlightEvent ? (
        <article className="panel live-booking" style={{ borderLeft: '4px solid var(--color-primary)' }}>
          <div>
            <span className="eyebrow">
              {highlightEvent.localDate
                ? formatDate(highlightEvent.localDate, { weekday: 'long', day: 'numeric', month: 'long' })
                : 'Tanggal kegiatan belum ditetapkan'}{' '}
              · {highlightEvent.startTime} - {highlightEvent.endTime} {timezone}
            </span>
            <h3 style={{ margin: '4px 0' }}>{highlightEvent.title}</h3>
            <p style={{ fontWeight: 700, color: 'var(--color-primary)', margin: '4px 0' }}>
              Sesi: {highlightEvent.activityTitle} ({highlightEvent.activityCategory})
            </p>
            <p style={{ fontSize: '0.88rem', color: 'var(--muted)', margin: 0 }}>
              Lokasi: <strong>{highlightEvent.locationName}</strong> · Terdaftar: {highlightEvent.registeredCount}/{highlightEvent.capacity} peserta
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <a
              href={
                safeHttpsUrl(highlightEvent.locationMapsUrl) ??
                `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${highlightEvent.locationName} ${highlightEvent.locationAddress}`)}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="button button-outline"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              <MapPin size={14} /> Peta
            </a>
            <button className="button button-primary" onClick={() => go('/dashboard/events')}>
              Buka Menu Event
            </button>
          </div>
        </article>
      ) : (
        <div className="panel" style={{ textAlign: 'center', padding: '24px' }}>
          <Tent size={28} style={{ color: 'var(--muted)', margin: '0 auto 8px' }} />
          <p style={{ margin: 0, color: 'var(--muted)' }}>Belum ada penugasan event luar studio yang aktif.</p>
        </div>
      )}
    </>
  )
}
