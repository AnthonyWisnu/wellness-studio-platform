import { ArrowRight, QrCode } from 'lucide-react'
import type { Booking } from '../../shared/api'
import { formatDate, localTime, money, statusName } from '../../shared/format'

type Props = {
  overview: boolean
  bookings: Booking[]
  timezone: string
  busy: boolean
  go: (path: string) => void
  onOpenTicket: (booking: Booking) => void
  onPaymentAction: (id: string, refresh: boolean) => void
  onCancelBooking: (id: string) => void
}

export function CustomerBookingsSection({
  overview,
  bookings,
  timezone,
  busy,
  go,
  onOpenTicket,
  onPaymentAction,
  onCancelBooking,
}: Props) {
  const visible = overview ? bookings.slice(0, 3) : bookings
  const nowMs = Date.now()

  return (
    <>
      <div className="live-section-head">
        <h2>{overview ? 'Booking Terdekat' : 'Booking Anda'}</h2>
        <button className="button button-outline" onClick={() => go('/jadwal')}>
          Pesan Kelas <ArrowRight size={15} />
        </button>
      </div>
      {visible.length ? (
        <div className="live-booking-list">
          {visible.map((row) => {
            const isFinished =
              (row.endsAt
                ? new Date(row.endsAt).getTime() <= nowMs
                : new Date(row.startsAt).getTime() <= nowMs) || row.sessionStatus === 'finished'
            const isStarted = new Date(row.startsAt).getTime() <= nowMs
            const canCancel =
              ['confirmed', 'pending_payment'].includes(row.status) && !isStarted && !isFinished

            return (
              <article className="panel live-booking" key={row.id}>
                <div>
                  <span className="eyebrow">
                    {formatDate(row.localDate, { weekday: 'long', day: 'numeric', month: 'long' })}
                  </span>
                  <h3>{row.title}</h3>
                  <p>
                    {localTime(row.startsAt, timezone)} WITA ·{' '}
                    {row.source === 'quota'
                      ? 'Jatah member'
                      : row.source === 'free'
                        ? 'Gratis'
                        : money(row.priceIdr)}
                  </p>
                </div>
                <div className="live-booking-actions">
                  {row.status === 'confirmed' && isFinished ? (
                    <span className="tag tag-gray">Selesai</span>
                  ) : (
                    <span
                      className={`tag ${row.status === 'confirmed' ? 'tag-green' : row.status === 'pending_payment' ? 'tag-gold' : 'tag-gray'}`}
                    >
                      {statusName(row.status)}
                    </span>
                  )}
                  {row.status === 'confirmed' && (
                    <button
                      className="button button-teal"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', minHeight: '36px' }}
                      onClick={() => onOpenTicket(row)}
                    >
                      <QrCode size={14} /> E-Ticket QR
                    </button>
                  )}
                  {row.status === 'pending_payment' && (
                    <>
                      <button
                        className="button button-primary"
                        disabled={busy}
                        onClick={() => void onPaymentAction(row.id, false)}
                      >
                        Lanjutkan Bayar
                      </button>
                      <button
                        className="button button-outline"
                        disabled={busy}
                        onClick={() => void onPaymentAction(row.id, true)}
                      >
                        Perbarui Status
                      </button>
                    </>
                  )}
                  {canCancel && (
                    <button
                      className="button button-danger"
                      disabled={busy}
                      style={{ minHeight: '36px' }}
                      onClick={() => void onCancelBooking(row.id)}
                    >
                      Batalkan
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="panel">
          <p style={{ margin: 0, color: 'var(--color-muted)' }}>Belum ada booking. Pilih kelas dari jadwal studio.</p>
        </div>
      )}
      {overview && bookings.length > 3 && (
        <button className="button button-text" onClick={() => go('/dashboard/bookings')}>
          Lihat Semua Booking <ArrowRight size={15} />
        </button>
      )}
    </>
  )
}
