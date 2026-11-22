import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Printer, X } from 'lucide-react'
import QRCode from 'qrcode'
import type { Actor, Booking } from '../../shared/api'
import { formatDate, localTime } from '../../shared/format'
import { useAccessibleModal } from '../../shared/useAccessibleModal'
import '../../shared/components/ModalOverlay.css'
import './TicketModal.css'

export function TicketModal({
  booking,
  actor,
  timezone,
  studioName,
  onClose,
}: {
  booking: Booking
  actor: Actor
  timezone: string
  studioName?: string
  onClose: () => void
}) {
  const [qrUrl, setQrUrl] = useState<string>('')
  const dialogRef = useRef<HTMLDivElement>(null)
  useAccessibleModal({ open: true, onClose, containerRef: dialogRef })

  useEffect(() => {
    const payload = JSON.stringify({
      app: 'wellness-boutique',
      type: 'pass',
      bookingId: booking.id,
      bookingCode: booking.bookingCode || booking.id,
    })

    void QRCode.toDataURL(payload, {
      width: 260,
      margin: 1,
      color: {
        dark: '#1b261b',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    }).then(setQrUrl)
  }, [booking])

  function handlePrint() {
    window.print()
  }

  return (
    <div className="wellness-ticket-overlay" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ticket-modal-title"
        className="wellness-ticket-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="wellness-ticket-header">
          <div className="wellness-ticket-brand">
            <h3>{studioName || 'Wellness Studio'}</h3>
            <span>Digital Studio Pass</span>
          </div>
          <span className="wellness-ticket-badge">
            <CheckCircle2 size={12} /> Terkonfirmasi
          </span>
        </div>

        <div className="wellness-ticket-punchline">
          <div className="wellness-ticket-divider" />
        </div>

        <div className="wellness-ticket-body">
          <h2 id="ticket-modal-title" className="wellness-ticket-class-title">
            {booking.title}
          </h2>

          <div className="wellness-ticket-grid">
            <div className="wellness-ticket-field">
              <span>Hari & Tanggal</span>
              <strong>
                {formatDate(booking.localDate, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </strong>
            </div>

            <div className="wellness-ticket-field">
              <span>Waktu Sesi</span>
              <strong>{localTime(booking.startsAt, timezone)} WITA</strong>
            </div>

            <div className="wellness-ticket-field">
              <span>Nama Peserta</span>
              <strong>{actor.fullName}</strong>
            </div>

            <div className="wellness-ticket-field">
              <span>Kode Tiket</span>
              <strong>{booking.bookingCode || `BK-${booking.id.slice(0, 8).toUpperCase()}`}</strong>
            </div>
          </div>

          <div className="wellness-ticket-qr-section">
            {qrUrl ? (
              <img
                src={qrUrl}
                alt={`QR Pass ${booking.bookingCode || booking.id}`}
                className="wellness-ticket-qr-img"
              />
            ) : (
              <div style={{ height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ fontSize: '0.8rem', color: '#777' }}>Menyiapkan QR Code...</span>
              </div>
            )}
            <div className="wellness-ticket-code">{booking.bookingCode || booking.id}</div>
            <p className="wellness-ticket-instruction">
              Tunjukkan QR Code ini kepada resepsionis saat tiba di studio untuk check-in kehadiran instan.
            </p>
          </div>
        </div>

        <div className="wellness-ticket-actions">
          <button className="button button-outline" type="button" onClick={handlePrint}>
            <Printer size={15} /> Cetak / PDF
          </button>
          <button className="button button-primary" type="button" onClick={onClose}>
            <X size={15} /> Tutup
          </button>
        </div>
      </div>
    </div>
  )
}
