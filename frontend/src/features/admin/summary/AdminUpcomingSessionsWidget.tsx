import { Armchair, CalendarDays, Coins, Plus, User } from 'lucide-react'
import type { AdminSession } from '../../../shared/api'
import { formatDate, localTime, money } from '../../../shared/format'

type Props = {
  upcoming: AdminSession[]
  timezone: string
  canFrontDesk: boolean
  busy: boolean
  go?: (path: string) => void
  onCancelSession: (id: string) => void
}

function shortTimezone(tz: string): string {
  if (tz === 'Asia/Makassar') return 'WITA'
  if (tz === 'Asia/Jakarta') return 'WIB'
  if (tz === 'Asia/Jayapura') return 'WIT'
  return tz.split('/').pop() ?? tz
}

export function AdminUpcomingSessionsWidget({
  upcoming,
  timezone,
  canFrontDesk,
  busy,
  go,
  onCancelSession,
}: Props) {
  return (
    <section className="card widget-card">
      <div className="card-head">
        <div>
          <h3>Jadwal & Sesi Kelas Studio</h3>
          <p>Daftar sesi kelas studio terdekat yang terjadwal.</p>
        </div>
        <div className="widget-actions">
          <button type="button" className="button button-primary" onClick={() => go?.('/dashboard/manage')}>
            <Plus size={15} aria-hidden="true" /> Kelola Sesi
          </button>
        </div>
      </div>

      <div className="admin-timeline-section">
        {upcoming.map((row) => (
          <article className="panel admin-session-item live-booking" key={row.id}>
            <div className="admin-session-item-left">
              <div className="admin-session-time-badge">
                <strong>{localTime(row.starts_at, timezone)}</strong>
                <small>{shortTimezone(timezone)}</small>
              </div>
              <div className="admin-session-info">
                <span className="eyebrow">
                  {formatDate(row.local_date.slice(0, 10), { weekday: 'long', day: 'numeric', month: 'long' })}
                </span>
                <h3>{row.title}</h3>
                <div className="admin-session-meta">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <User size={13} aria-hidden="true" /> {row.coach_name}
                  </span>
                  <span>·</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Coins size={13} aria-hidden="true" /> {money(row.price_idr)}
                  </span>
                  <span>·</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Armchair size={13} aria-hidden="true" /> {row.capacity} kursi
                  </span>
                </div>
              </div>
            </div>

            <div className="admin-session-item-actions">
              {canFrontDesk && (
                <button type="button" className="button button-outline" onClick={() => go?.('/dashboard/attendance')}>
                  Presensi
                </button>
              )}
              <button
                type="button"
                className="button button-outline admin-danger-outline"
                disabled={busy}
                onClick={() => onCancelSession(row.id)}
              >
                Batalkan sesi
              </button>
            </div>
          </article>
        ))}
        {!upcoming.length && (
          <div className="panel" style={{ textAlign: 'center', padding: '32px' }}>
            <CalendarDays size={28} style={{ color: 'var(--muted)', margin: '0 auto 8px' }} aria-hidden="true" />
            <p style={{ margin: 0, color: 'var(--muted)' }}>Belum ada sesi mendatang yang terjadwal.</p>
          </div>
        )}
      </div>
    </section>
  )
}
