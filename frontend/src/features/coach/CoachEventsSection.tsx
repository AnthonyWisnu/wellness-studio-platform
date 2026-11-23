import { MapPin, Tent } from 'lucide-react'
import { formatDate } from '../../shared/format'
import { safeHttpsUrl } from '../../shared/url'
import type { CoachCommunityEvent } from './types'

type Props = {
  events: CoachCommunityEvent[]
  loading: boolean
  timezone: string
}

export function CoachEventsSection({ events, loading, timezone }: Props) {
  return (
    <div className="coach-list-stack">
      <div className="coach-section-head">
        <div>
          <h2>Event Komunitas Luar Studio</h2>
          <p>Kegiatan luar ruangan dan gathering komunitas yang Anda pandu sebagai instruktur.</p>
        </div>
      </div>

      {loading ? (
        <div className="coach-skeleton-list" role="status" aria-live="polite">
          <div className="coach-skeleton-card" />
          <span className="sr-only">Memuat event komunitas...</span>
        </div>
      ) : events.length > 0 ? (
        <div className="coach-events-grid">
          {events.map((evt) => (
            <article className="panel coach-event-card" key={evt.activityId}>
              <div className="coach-event-info">
                <span className="eyebrow">
                  {evt.localDate
                    ? formatDate(evt.localDate, { weekday: 'long', day: 'numeric', month: 'long' })
                    : 'Tanggal belum ditetapkan'}{' '}
                  · {evt.startTime} - {evt.endTime} ({timezone})
                </span>
                <h3>{evt.title}</h3>
                <p className="coach-event-sub">
                  {evt.activityTitle} ({evt.activityCategory})
                </p>
                <p className="coach-event-meta">
                  Lokasi: <strong>{evt.locationName}</strong>
                  {evt.locationAddress ? ` · ${evt.locationAddress}` : ''}
                </p>
                <p className="coach-event-meta">
                  Terdaftar: <strong>{evt.registeredCount}</strong> / {evt.capacity} peserta
                </p>
              </div>
              <div className="coach-event-actions">
                <a
                  href={
                    safeHttpsUrl(evt.locationMapsUrl) ??
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${evt.locationName} ${evt.locationAddress}`)}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="button button-outline"
                >
                  <MapPin size={15} aria-hidden="true" /> Peta Lokasi
                </a>
                <a href={`/events/${evt.slug}`} target="_blank" rel="noreferrer" className="button button-primary">
                  Brosur Acara
                </a>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="panel coach-empty-box">
          <Tent size={30} aria-hidden="true" />
          <p>Belum ada penugasan event luar studio yang aktif.</p>
        </div>
      )}
    </div>
  )
}
