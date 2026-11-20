import { UserCheck } from 'lucide-react'
import type { CheckInResult } from '../../../shared/api'

export interface RecentCheckIn extends CheckInResult {
  timestamp: Date
}

export function RecentCheckInsCard({
  items,
  timezone,
}: {
  items: RecentCheckIn[]
  timezone: string
}) {
  if (!items.length) return null

  return (
    <div className="panel" style={{ borderLeft: '4px solid #0284c7' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
        <UserCheck size={20} style={{ color: '#0284c7' }} />
        <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Tamu yang Baru Saja Diverifikasi di Lobi</h3>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {items.map((item) => (
          <div
            key={item.bookingId}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '10px 14px',
              borderRadius: 0,
              background: 'var(--color-canvas)',
              border: '1px solid var(--color-border)',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <strong>{item.customerName}</strong>
              <span style={{ color: 'var(--color-muted)', fontSize: '0.85rem', marginLeft: '8px' }}>
                {item.classTitle}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {item.lockerCode && (
                <span
                  style={{
                    padding: '3px 9px',
                    background: 'var(--badge-blue-bg)',
                    borderRadius: 0,
                    color: 'var(--badge-blue-ink)',
                    fontSize: '0.8rem',
                    fontWeight: 800,
                  }}
                >
                  {item.lockerCode}
                </span>
              )}
              <small style={{ color: 'var(--color-muted)' }}>
                {new Intl.DateTimeFormat('id-ID', {
                  timeZone: timezone,
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                }).format(item.timestamp)}
              </small>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
