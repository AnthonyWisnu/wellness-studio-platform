import { useRef, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { api } from '../../../shared/api'
import { useConfirm } from '../../../shared/confirm-context'
import { errorMessage } from '../../../shared/errors'
import { useAccessibleModal } from '../../../shared/useAccessibleModal'
import '../../../shared/components/ModalOverlay.css'
import type { ActivityInput, CommunityEvent } from './event-types'
import { EventActivitiesInput } from './EventActivitiesInput'
import { buildEventPayload, initialEventActivities } from './event-form-mapper'

type Props = {
  event: CommunityEvent | null
  onClose: () => void
  onSaved: () => void
  show: (text: string) => void
}

export function EventEditorDialog({ event, onClose, onSaved, show }: Props) {
  const confirm = useConfirm()
  const [title, setTitle] = useState(event?.title ?? '')
  const [description, setDescription] = useState(event?.description ?? '')
  const [locationName, setLocationName] = useState(event?.locationName ?? '')
  const [locationAddress, setLocationAddress] = useState(event?.locationAddress ?? '')
  const [locationMapsUrl, setLocationMapsUrl] = useState(event?.locationMapsUrl ?? '')
  const [startDate, setStartDate] = useState(event?.startDate ?? '')
  const [endDate, setEndDate] = useState(event?.endDate ?? '')
  const [status, setStatus] = useState<'draft' | 'published' | 'completed' | 'cancelled'>(
    event?.status ?? 'published',
  )
  const [activities, setActivities] = useState<ActivityInput[]>(() => initialEventActivities(event))
  const [busy, setBusy] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  useAccessibleModal({ open: true, onClose, containerRef: dialogRef })

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (event && event.status !== 'cancelled' && status === 'cancelled') {
      const ok = await confirm({
        title: `Batalkan event "${event.title}"?`,
        description:
          'Pembatalan event akan mengembalikan seluruh pembayaran peserta terdaftar ke saldo dompet masing-masing secara otomatis. Tindakan ini tercatat pada log audit.',
        confirmLabel: 'Ya, batalkan event',
        tone: 'danger',
      })
      if (!ok) return
    }
    setBusy(true)
    const payload = buildEventPayload({
      title, description, locationName, locationAddress, locationMapsUrl, startDate, endDate, status, activities,
    })
    try {
      if (event) {
        await api(`/admin/events/${event.id}`, { method: 'PUT', body: payload })
        show('Event komunitas berhasil diperbarui.')
      } else {
        await api('/admin/events', { method: 'POST', body: payload })
        show('Event komunitas berhasil dibuat.')
      }
      onSaved()
      onClose()
    } catch (err) {
      show(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="wellness-ticket-overlay"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-editor-title"
        className="panel wellness-ticket-card wellness-modal-shell"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 'min(700px, 100%)',
          width: '100%',
        }}
      >
        <div className="wellness-modal-head">
          <div style={{ minWidth: 0 }}>
            <h3 id="event-editor-title" style={{ margin: 0 }}>{event ? 'Edit Event Komunitas' : 'Buat Event Komunitas Baru'}</h3>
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

        <form
          id="event-editor-form"
          onSubmit={(e) => void handleSubmit(e)}
          className="live-form wellness-modal-body"
        >
          <label>
            Nama Event Acara
            <input required minLength={3} maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '10px' }}>
            <label>
              Nama Tempat / Lokasi
              <input required placeholder="Contoh: Pantai Sanur" value={locationName} onChange={(e) => setLocationName(e.target.value)} />
            </label>
            <label>
              Alamat Lengkap
              <input placeholder="Contoh: Jl. Cemara, Sanur" value={locationAddress} onChange={(e) => setLocationAddress(e.target.value)} />
            </label>
          </div>

          <label>
            Tautan Google Maps (URL Pin Lokasi Presisi)
            <input
              type="url"
              placeholder="Contoh: https://maps.app.goo.gl/... atau https://maps.google.com/?q=..."
              value={locationMapsUrl}
              onChange={(e) => setLocationMapsUrl(e.target.value)}
            />
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: '10px' }}>
            <label>
              Tanggal Mulai
              <input required type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </label>
            <label>
              Tanggal Selesai
              <input required type="date" value={endDate || startDate} onChange={(e) => setEndDate(e.target.value)} />
            </label>
          </div>

          <label>
            Status Event
            <select value={status} onChange={(e) => setStatus(e.target.value as 'draft' | 'published' | 'completed' | 'cancelled')}>
              <option value="published">Dipublikasikan (Buka Pendaftaran)</option>
              <option value="draft">Draf (Internal)</option>
              <option value="completed">Selesai Terlaksana</option>
              <option value="cancelled">Dibatalkan, pembayaran dikreditkan ke wallet</option>
            </select>
          </label>

          <label>
            Deskripsi / Pesan Singkat Promosi
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>

          <EventActivitiesInput
            activities={activities}
            onChange={setActivities}
            show={show}
            startDate={startDate}
            endDate={endDate || startDate}
          />
        </form>

        <div className="wellness-modal-foot">
          <button type="button" className="button button-outline" onClick={onClose} disabled={busy} style={{ flex: '1 1 160px', whiteSpace: 'normal' }}>Batal</button>
          <button type="submit" form="event-editor-form" className="button button-primary" disabled={busy} style={{ flex: '1 1 160px', whiteSpace: 'normal' }}>
            {busy ? 'Menyimpan...' : 'Simpan Event'}
          </button>
        </div>
      </div>
    </div>
  )
}
