import { useState, type FormEvent } from 'react'
import { Clock, User, Users } from 'lucide-react'
import type { Actor } from '../../shared/api'
import { formatDate, money } from '../../shared/format'
import type { EventActivity } from '../admin/events/event-types'

type Props = {
  activities: EventActivity[]
  selected: string
  select: (id: string) => void
  paid: boolean
  busy: boolean
  actor: Actor | null
  timezone: string
  seatHoldMinutes?: number
  eventBookingCutoffMinutes?: number
  fallbackDate?: string
  submit: (guest: {
    guestName: string
    guestEmail: string
    guestPhone?: string
    acceptedTerms?: boolean
    acceptedPrivacy?: boolean
  }) => Promise<void>
}

export function EventRegistrationForm({
  activities,
  selected,
  select,
  paid,
  busy,
  actor,
  timezone,
  seatHoldMinutes = 15,
  eventBookingCutoffMinutes = 15,
  fallbackDate,
  submit,
}: Props) {
  const [name, setName] = useState(actor?.fullName ?? '')
  const [email, setEmail] = useState(actor?.email ?? '')
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false)
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await submit({
      guestName: name.trim(),
      guestEmail: email.trim(),
      acceptedTerms,
      acceptedPrivacy,
    })
  }
  return (
    <form className="live-form event-registration" onSubmit={(event) => void handleSubmit(event)}>
      <fieldset className="event-activity-options">
        <legend>Pilih kegiatan</legend>
        {activities.map((activity) => {
          const displayDate = activity.localDate || fallbackDate
          return (
            <label className="event-activity-option" key={activity.id}>
              <input
                type="radio"
                name="activity"
                value={activity.id}
                checked={selected === activity.id}
                onChange={() => select(activity.id)}
                required
              />
              <span className="event-activity-copy">
                <strong>{activity.title}</strong>
                {displayDate && <span>{formatDate(displayDate, { dateStyle: 'long' })}</span>}
                <span>
                  <Clock size={16} aria-hidden="true" /> {activity.startTime} - {activity.endTime},{' '}
                  {timezone}
                </span>
                <span>
                  <User size={16} aria-hidden="true" /> {activity.coachName}
                </span>
                <span>
                  <Users size={16} aria-hidden="true" /> {activity.seatsLeft ?? activity.capacity}{' '}
                  kursi tersedia
                </span>
                <strong>{activity.priceIdr > 0 ? money(activity.priceIdr) : 'Gratis'}</strong>
              </span>
            </label>
          )
        })}
      </fieldset>
      {paid ? (
        <div className="event-payment-summary">
          <h2>Daftar dengan akun pelanggan</h2>
          <p>
            {actor?.role === 'customer'
              ? `Tiket akan terdaftar atas nama ${actor.fullName} (${actor.email}).`
              : 'Masuk terlebih dahulu. Tiket diterbitkan setelah pembayaran dikonfirmasi.'}
          </p>
          <p>
            Pendaftaran ditutup {eventBookingCutoffMinutes} menit sebelum kegiatan. Kursi ditahan selama{' '}
            {seatHoldMinutes} menit sejak checkout.
          </p>
          <p>Jika pembayaran terlambat dan kursi tidak tersedia, dana masuk ke wallet Anda.</p>
          <small>Pembayaran diproses aman melalui gerbang pembayaran Midtrans.</small>
        </div>
      ) : (
        <>
          <label>
            Nama lengkap
            <input
              autoComplete="name"
              required
              minLength={2}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Email
            <input
              autoComplete="email"
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="live-checkbox">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              required
            />{' '}
            Saya menyetujui{' '}
            <a href="/syarat-ketentuan" target="_blank" rel="noopener noreferrer">
              Syarat &amp; Ketentuan
            </a>{' '}
            kegiatan.
          </label>
          <label className="live-checkbox">
            <input
              type="checkbox"
              checked={acceptedPrivacy}
              onChange={(e) => setAcceptedPrivacy(e.target.checked)}
              required
            />{' '}
            Saya menyetujui pemrosesan data pendaftaran sesuai{' '}
            <a href="/kebijakan-privasi" target="_blank" rel="noopener noreferrer">
              Kebijakan Privasi
            </a>{' '}
            (UU PDP).
          </label>
        </>
      )}
      <button
        className="button button-primary"
        disabled={
          busy ||
          (paid && Boolean(actor) && actor?.role !== 'customer') ||
          (!paid && (!acceptedTerms || !acceptedPrivacy))
        }
      >
        {busy
          ? 'Memproses...'
          : paid
            ? actor
              ? 'Lanjutkan ke pembayaran'
              : 'Masuk untuk mendaftar'
            : 'Daftar kegiatan gratis'}
      </button>
    </form>
  )
}
