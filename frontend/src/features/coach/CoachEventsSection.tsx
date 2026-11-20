import { MapPin, Tent } from 'lucide-react'
import { formatDate } from '../../shared/format'
import { safeHttpsUrl } from '../../shared/url'
import type { CoachCommunityEvent } from './types'

type Props = {
  events: CoachCommunityEvent[]
  timezone: string
}

export function CoachEventsSection({ events, timezone }: Props) {
  return (
    <div className="live-coach-events-view">
      <div className="live-section-head">
        <div>
          <h2>Event Komunitas Luar Studio</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: '0.88rem' }}>
            Kegiatan luar ruangan dan gathering komunitas studio yang Anda pandu sebagai instruktur.
          </p>
        </div>
      </div>
      <div className="live-booking-list" style={{ marginTop: '16px' }}>
        {events.map((evt) => (
          <article className="panel live-booking" key={evt.activityId} style={{ padding: '22px', borderRadius: 0 }}>
            <div>
              <span className="eyebrow">
                {evt.localDate
                  ? formatDate(evt.localDate, { weekday: 'long', day: 'numeric', month: 'long' })
                  : 'Tanggal kegiatan belum ditetapkan'}{' '}
                · {evt.startTime} - {evt.endTime} {timezone}
              </span>
              <h3 style={{ fontSize: '18px', margin: '6px 0' }}>{evt.title}</h3>
              <p style={{ fontWeight: 700, color: 'var(--color-primary)', margin: '4px 0' }}>
                Sesi: {evt.activityTitle} ({evt.activityCategory})
              </p>
              <p style={{ fontSize: '0.88rem', color: 'var(--muted)', margin: '4px 0' }}>
                Lokasi: <strong>{evt.locationName}</strong> · {evt.locationAddress || 'Lokasi terlampir'}
              </p>
              <p style={{ fontSize: '0.85rem', color: 'var(--color-muted)', marginTop: '6px' }}>
                Terdaftar: <strong>{evt.registeredCount}</strong> / {evt.capacity} peserta
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <a
                href={
                  safeHttpsUrl(evt.locationMapsUrl) ??
                  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${evt.locationName} ${evt.locationAddress}`)}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="button button-outline"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <MapPin size={14} /> Peta Lokasi
              </a>
              <a href={`/events/${evt.slug}`} target="_blank" rel="noreferrer" className="button button-teal">
                Brosur Acara
              </a>
            </div>
          </article>
        ))}
        {!events.length && (
          <div className="panel" style={{ textAlign: 'center', padding: '40px 20px', borderRadius: 0 }}>
            <Tent size={32} style={{ color: 'var(--muted)', margin: '0 auto 10px' }} />
            <p style={{ margin: 0, color: 'var(--muted)', fontSize: '14px' }}>
              Belum ada penugasan event luar studio yang aktif.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
