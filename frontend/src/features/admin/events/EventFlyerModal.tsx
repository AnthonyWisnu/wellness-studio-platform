import { useEffect, useRef, useState } from 'react'
import { Copy, MapPin, Printer, X } from 'lucide-react'
import QRCode from 'qrcode'
import { formatDate } from '../../../shared/format'
import { useAccessibleModal } from '../../../shared/useAccessibleModal'
import '../../../shared/components/ModalOverlay.css'
import type { CommunityEvent } from './event-types'

type Props = {
  event: CommunityEvent | null
  onClose: () => void
  show: (text: string) => void
}

export function EventFlyerModal({ event, onClose, show }: Props) {
  const [qrUrl, setQrUrl] = useState<string>('')
  const dialogRef = useRef<HTMLDivElement>(null)
  useAccessibleModal({ open: Boolean(event), onClose, containerRef: dialogRef })

  const shareUrl = event
    ? `${window.location.origin}/events/${event.slug}`
    : ''

  useEffect(() => {
    if (!shareUrl) return
    void QRCode.toDataURL(shareUrl, {
      width: 280,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
      errorCorrectionLevel: 'H',
    }).then(setQrUrl)
  }, [shareUrl])

  if (!event) return null

  function copyLink() {
    void navigator.clipboard.writeText(shareUrl)
    show('Tautan pendaftaran event berhasil disalin ke clipboard.')
  }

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
        aria-labelledby="event-flyer-title"
        className="panel wellness-ticket-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 'min(520px, 100%)',
          width: '100%',
          maxHeight: 'calc(100dvh - 32px)',
          overflowY: 'auto',
          padding: '20px',
          background: '#ffffff',
          border: '1px solid var(--color-border)',
          borderRadius: 0,
          boxSizing: 'border-box',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', gap: '8px' }}>
          <div style={{ minWidth: 0 }}>
            <span className="eyebrow" style={{ color: 'var(--color-primary)', fontWeight: 800 }}>
              BROSUR PROMOSI MEDIA SOSIAL
            </span>
            <h3 id="event-flyer-title" style={{ margin: 0, fontSize: '1.2rem', color: 'var(--color-ink)' }}>
              {event.title}
            </h3>
          </div>
          <button
            type="button"
            className="button button-text"
            aria-label="Tutup dialog"
            onClick={onClose}
            style={{
              width: '44px',
              height: '44px',
              minWidth: '44px',
              minHeight: '44px',
              padding: 0,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div
          id="event-flyer-content"
          style={{
            background: '#ffffff',
            borderRadius: 0,
            padding: '16px',
            border: '1px solid var(--color-border)',
            textAlign: 'center',
            boxShadow: 'none',
          }}
        >
          <div style={{ fontSize: '12px', letterSpacing: '1.5px', textTransform: 'uppercase', color: 'var(--color-muted)', fontWeight: 700 }}>
            WELLNESS STUDIO COMMUNITY
          </div>
          <h2 style={{ margin: '8px 0', fontSize: '1.45rem', color: 'var(--color-ink)', fontFamily: 'var(--font-display)' }}>
            {event.title}
          </h2>
          <p style={{ margin: '0 0 14px', fontSize: '0.88rem', color: 'var(--color-muted)' }}>
            {event.description || 'Mari bergabung bersama komunitas yoga dan pilates di ruang terbuka.'}
          </p>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexWrap: 'wrap',
              gap: '6px',
              padding: '6px 12px',
              maxWidth: '100%',
              background: 'var(--badge-ink-bg)',
              borderRadius: 0,
              fontSize: '0.84rem',
              color: 'var(--badge-ink-ink)',
              fontWeight: 700,
              marginBottom: '16px',
            }}
          >
            <MapPin size={14} /> {event.locationName} ·{' '}
            {formatDate(event.startDate, { day: 'numeric', month: 'short', year: 'numeric' })}
            {event.endDate !== event.startDate &&
              ` sampai ${formatDate(event.endDate, { day: 'numeric', month: 'short', year: 'numeric' })}`}
          </div>

          <div style={{ margin: '14px 0', display: 'flex', justifyContent: 'center' }}>
            {qrUrl ? (
              <div style={{ padding: '10px', background: '#ffffff', borderRadius: 0, border: '1px solid var(--color-border)' }}>
                <img src={qrUrl} alt={`QR Link ${event.title}`} style={{ width: '180px', height: '180px', display: 'block', borderRadius: 0 }} />
                <span style={{ fontSize: '11px', color: 'var(--color-muted)', display: 'block', marginTop: '4px' }}>
                  Scan untuk Mendaftar Langsung
                </span>
              </div>
            ) : (
              <p>Menyiapkan QR Code...</p>
            )}
          </div>

          <div style={{ background: 'var(--color-surface-subtle)', border: '1px solid var(--color-border)', padding: '12px 14px', borderRadius: 0, textAlign: 'left', marginTop: '12px' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--color-ink)', display: 'block', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Rangkaian Sesi Kegiatan:
            </span>
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12px', color: 'var(--color-muted)', lineHeight: 1.6 }}>
              {event.activities?.length ? (
                event.activities.map((act) => (
                  <li key={act.id}>
                    <strong>{act.title}</strong> ·{' '}
                    {act.localDate
                      ? formatDate(act.localDate, { day: 'numeric', month: 'short' })
                      : 'Tanggal belum ditetapkan'}{' '}
                    ({act.startTime} - {act.endTime}) · Kuota: {act.capacity} orang
                  </li>
                ))
              ) : (
                <li>Sesi kelas terbuka dan pengenalan studio</li>
              )}
            </ul>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', marginTop: '16px', flexWrap: 'wrap' }}>
          <button type="button" className="button button-outline" onClick={copyLink} style={{ flex: '1 1 170px', whiteSpace: 'normal' }}>
            <Copy size={15} /> Salin Link Pendaftaran
          </button>
          <button type="button" className="button button-teal" onClick={handlePrint} style={{ flex: '1 1 170px', whiteSpace: 'normal' }}>
            <Printer size={15} /> Cetak / Simpan PDF
          </button>
        </div>
      </div>
    </div>
  )
}
