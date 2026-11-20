import { ArrowRight, CalendarDays, QrCode } from 'lucide-react'
import type { Booking, Membership } from '../../shared/api'
import { formatDate, localTime, money } from '../../shared/format'

type Props = {
  member: boolean
  quota: Membership['quota'][number] | undefined
  balance: number
  bookings: Booking[]
  timezone: string
  go: (path: string) => void
  onOpenTicket: (booking: Booking) => void
}

export function CustomerOverview({
  member,
  quota,
  balance,
  bookings,
  timezone,
  go,
  onOpenTicket,
}: Props) {
  const nowMs = Date.now()
  const nextBooking = bookings
    .filter((b) => b.status === 'confirmed' && new Date(b.startsAt).getTime() > nowMs)
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0]

  return (
    <>
      <div className="live-stats">
        <div className="panel">
          <span className="eyebrow">STATUS PAKET</span>
          <h2>{member ? 'Member aktif' : 'Pelanggan'}</h2>
          <p>{member ? 'Akses semua tingkat kelas' : 'Anda dapat memesan kelas pemula.'}</p>
        </div>
        <div className="panel">
          <span className="eyebrow">JATAH BULAN INI</span>
          <h2>{quota ? `${Math.max(0, quota.total - quota.used)} / ${quota.total}` : '-'}</h2>
          <p>{quota ? `${quota.used} kelas sudah digunakan` : 'Belum ada paket aktif bulan ini.'}</p>
        </div>
        <div className="panel">
          <span className="eyebrow">SALDO KELAS</span>
          <h2>{money(balance)}</h2>
          <p>Hanya untuk pembelian kelas satuan.</p>
        </div>
      </div>

      {nextBooking ? (
        <div
          className="panel"
          style={{
            margin: '18px 0',
            background: '#0f172a',
            border: '1px solid #0f172a',
            borderLeft: '6px solid var(--color-primary)',
            color: '#fff',
            borderRadius: 0,
            padding: '22px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '20px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '11px',
                fontWeight: 800,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: '#93c5fd',
                marginBottom: '6px',
              }}
            >
              <CalendarDays size={13} style={{ color: '#93c5fd' }} /> Sesi Terdekat Anda
            </span>
            <h3 style={{ margin: '0 0 6px', fontSize: '22px', fontWeight: 800, color: '#fff' }}>
              {nextBooking.title}
            </h3>
            <p style={{ margin: 0, fontSize: '13.5px', color: '#cbd5e1' }}>
              {formatDate(nextBooking.localDate, { weekday: 'long', day: 'numeric', month: 'long' })}{' '}
              · {localTime(nextBooking.startsAt, timezone)} WITA
            </p>
          </div>
          <button
            className="button button-teal"
            style={{
              fontWeight: 700,
              padding: '12px 20px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              borderRadius: 0,
            }}
            onClick={() => onOpenTicket(nextBooking)}
          >
            <QrCode size={16} /> Buka E-Ticket Masuk
          </button>
        </div>
      ) : (
        <div
          className="panel"
          style={{
            margin: '18px 0',
            background: '#ffffff',
            border: '1px solid var(--color-border)',
            borderLeft: '4px solid var(--color-primary)',
            borderRadius: 0,
            padding: '20px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '11px',
                fontWeight: 800,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: 'var(--color-primary)',
                marginBottom: '4px',
              }}
            >
              <CalendarDays size={13} /> Sesi Terdekat Anda
            </span>
            <h3 style={{ margin: '0 0 4px', fontSize: '18px', fontWeight: 800, color: 'var(--color-ink)' }}>
              Belum Ada Jadwal Kelas Mendatang
            </h3>
            <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--color-muted)' }}>
              Jelajahi jadwal studio dan pesan kelas yoga atau pilates favorit Anda hari ini.
            </p>
          </div>
          <button
            className="button button-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            onClick={() => go('/jadwal')}
          >
            Jelajahi Jadwal Kelas <ArrowRight size={15} />
          </button>
        </div>
      )}
    </>
  )
}
