import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, CheckCircle2, Search, X } from 'lucide-react'
import { api } from '../../../shared/api'
import { localDateTime } from '../../../shared/format'
import { errorMessage } from '../../../shared/errors'
import { useAccessibleModal } from '../../../shared/useAccessibleModal'
import '../../../shared/components/ModalOverlay.css'
import type { CommunityEvent, EventRegistration } from './event-types'

const EVENT_CHECKIN_EARLY_MS = 60 * 60_000

type CheckInWindow =
  | { state: 'ready' }
  | { state: 'inactive' | 'ended'; reason: string }
  | { state: 'too_early'; reason: string }

function getEventCheckInWindow(
  item: EventRegistration,
  eventStatus: CommunityEvent['status'],
  fallbackTimezone: string,
): CheckInWindow {
  if (eventStatus !== 'published') {
    return { state: 'inactive', reason: eventStatus === 'completed' ? 'Event selesai' : 'Event belum aktif' }
  }
  if (!item.activityStartsAt || !item.activityEndsAt) {
    return { state: 'inactive', reason: 'Jadwal kegiatan belum ditetapkan' }
  }
  const nowMs = Date.now()
  const opensAtMs = new Date(item.activityStartsAt).getTime() - EVENT_CHECKIN_EARLY_MS
  const endsAtMs = new Date(item.activityEndsAt).getTime()
  if (nowMs < opensAtMs) {
    const tz = item.timezone || fallbackTimezone || 'Asia/Makassar'
    const opensLabel = new Intl.DateTimeFormat('id-ID', {
      timeZone: tz,
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(opensAtMs))
    return { state: 'too_early', reason: `Dibuka ${opensLabel}` }
  }
  if (nowMs > endsAtMs) {
    return { state: 'ended', reason: 'Kegiatan selesai' }
  }
  return { state: 'ready' }
}

type Props = {
  event: CommunityEvent | null
  timezone: string
  onClose: () => void
  show: (text: string) => void
}

export function EventRosterDialog({ event, timezone, onClose, show }: Props) {
  const [items, setItems] = useState<EventRegistration[]>([])
  const [search, setSearch] = useState('')
  const [checkInCode, setCheckInCode] = useState('')
  const [busy, setBusy] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  useAccessibleModal({ open: Boolean(event), onClose, containerRef: dialogRef })

  const load = useCallback(() => {
    if (!event) return
    setBusy(true)
    void api<EventRegistration[]>(`/admin/events/${event.id}/registrations`)
      .then(setItems)
      .catch((err) => show(errorMessage(err)))
      .finally(() => setBusy(false))
  }, [event, show])

  useEffect(() => {
    load()
  }, [load])

  if (!event) return null

  async function handleCheckIn(code: string) {
    if (!code.trim()) return
    setBusy(true)
    try {
      await api(`/admin/events/registrations/${encodeURIComponent(code.trim())}/check-in`, {
        method: 'POST',
      })
      show('Peserta berhasil diverifikasi hadir di lokasi event.')
      setCheckInCode('')
      load()
    } catch (err) {
      show(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const filtered = items.filter(
    (item) =>
      item.guestName.toLowerCase().includes(search.toLowerCase()) ||
      item.guestEmail.toLowerCase().includes(search.toLowerCase()) ||
      item.ticketCode.toLowerCase().includes(search.toLowerCase()),
  )
  const anyWindowReady = items.some(
    (item) => item.status === 'registered' && getEventCheckInWindow(item, event.status, timezone).state === 'ready',
  )

  return (
    <div className="wellness-ticket-overlay" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-roster-title"
        className="panel wellness-ticket-card wellness-modal-shell"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 'min(680px, 100%)',
          width: '100%',
        }}
      >
        <div className="wellness-modal-head">
          <div style={{ minWidth: 0 }}>
            <h3 id="event-roster-title" style={{ margin: 0 }}>Roster Peserta: {event.title}</h3>
          </div>
          <button
            type="button"
            className="button button-text wellness-modal-close"
            aria-label="Tutup dialog"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="wellness-modal-body">
          <div style={{ display: 'flex', gap: '8px', marginBottom: anyWindowReady || items.length === 0 ? '14px' : '8px', flexWrap: 'wrap' }}>
            <input
              placeholder="Ketik atau scan kode tiket untuk check-in instan..."
              value={checkInCode}
              onChange={(e) => setCheckInCode(e.target.value)}
              disabled={busy || (items.length > 0 && !anyWindowReady)}
              style={{ flex: '1 1 200px', minWidth: 0, padding: '8px 12px', borderRadius: 0, border: '1px solid #cbd5e1', fontSize: '13px' }}
            />
            <button
              type="button"
              className="button button-create"
              onClick={() => void handleCheckIn(checkInCode)}
              disabled={busy || !checkInCode.trim() || (items.length > 0 && !anyWindowReady)}
            >
              <CheckCircle2 size={15} /> Check-In
            </button>
          </div>
          {items.length > 0 && !anyWindowReady && (
            <p style={{ margin: '0 0 12px', fontSize: '12px', color: '#9a3412', fontWeight: 600 }}>
              Check-in peserta event dibuka mulai 60 menit sebelum masing-masing sesi kegiatan dimulai hingga selesai.
            </p>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '1 1 200px', maxWidth: '100%' }}>
              <Search size={14} style={{ color: '#475569' }} />
              <input
                placeholder="Cari nama, email, tiket..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ padding: '6px 10px', borderRadius: 0, border: '1px solid #cbd5e1', fontSize: '12.5px', width: '100%' }}
              />
            </div>
            <span style={{ fontSize: '12px', color: '#475569', fontWeight: 600 }}>
              Total Terdaftar: {items.length} orang ({items.filter((i) => i.status === 'attended').length} Hadir)
            </span>
          </div>

          <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: 0 }}>
            <table className="admin-account-table" style={{ margin: 0 }}>
              <thead>
                <tr>
                  <th>Peserta</th>
                  <th>Sesi Kegiatan</th>
                  <th>Kode Tiket</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.guestName}</strong>
                      <small>{item.guestEmail} {item.guestPhone ? `· ${item.guestPhone}` : ''}</small>
                    </td>
                    <td>
                      <small>
                        {item.activityTitle} ({item.startTime})
                      </small>
                    </td>
                    <td>
                      <code>{item.ticketCode}</code>
                    </td>
                    <td>
                      <span className={`tag ${item.status === 'attended' ? 'tag-green' : 'tag-gold'}`}>
                        {{
                          attended: 'Hadir',
                          registered: 'Terdaftar',
                          pending_payment: 'Menunggu bayar',
                          cancelled: 'Dibatalkan',
                          expired: 'Kedaluwarsa',
                          failed: 'Gagal',
                          credited: 'Dikreditkan ke wallet',
                        }[item.status]}
                      </span>
                      <small style={{ display: 'block', color: '#475569', fontSize: '11.5px', marginTop: '2px' }}>
                        {localDateTime(item.createdAt, timezone)}
                      </small>
                    </td>
                    <td>
                      {item.status === 'registered' ? (
                        (() => {
                          const win = getEventCheckInWindow(item, event.status, timezone)
                          if (win.state === 'ready') {
                            return (
                              <button
                                type="button"
                                className="button button-primary"
                                style={{ padding: '6px 12px', fontSize: '12.5px', minHeight: '44px' }}
                                onClick={() => void handleCheckIn(item.ticketCode)}
                                disabled={busy}
                              >
                                <Check size={14} aria-hidden="true" /> Tandai Hadir
                              </button>
                            )
                          }
                          return (
                            <small style={{ color: '#64748b', fontWeight: 600 }}>
                              {win.state === 'ended'
                                ? 'Sesi berakhir'
                                : win.state === 'inactive'
                                  ? 'Tidak aktif'
                                  : 'Belum waktunya'}
                              <span style={{ display: 'block', fontWeight: 400 }}>{win.reason}</span>
                            </small>
                          )
                        })()
                      ) : (
                        <small style={{ color: item.status === 'attended' ? '#16a34a' : '#475569', fontWeight: 600 }}>
                          {item.status === 'attended' ? 'Tercatat' : 'Belum dapat check-in'}
                        </small>
                      )}
                    </td>
                  </tr>
                ))}
                {!filtered.length && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: '24px', color: '#475569' }}>
                      Belum ada peserta terdaftar.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
