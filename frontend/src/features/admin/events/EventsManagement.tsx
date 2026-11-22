import { useCallback, useEffect, useState } from 'react'
import { CalendarCheck2, CalendarDays, Edit3, MapPin, Plus, QrCode, Trash2, Users } from 'lucide-react'
import { api } from '../../../shared/api'
import { useConfirm } from '../../../shared/confirm-context'
import { formatDate } from '../../../shared/format'
import { errorMessage } from '../../../shared/errors'
import { EventEditorDialog } from './EventEditorDialog'
import { EventFlyerModal } from './EventFlyerModal'
import { EventRosterDialog } from './EventRosterDialog'
import type { CommunityEvent } from './event-types'

type Props = {
  timezone: string
  show: (message: string) => void
}

export function EventsManagement({ timezone, show }: Props) {
  const confirm = useConfirm()
  const [events, setEvents] = useState<CommunityEvent[]>([])
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState<CommunityEvent | null>(null)
  const [flyerEvent, setFlyerEvent] = useState<CommunityEvent | null>(null)
  const [rosterEvent, setRosterEvent] = useState<CommunityEvent | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(() => {
    void api<CommunityEvent[]>('/admin/events')
      .then(setEvents)
      .catch((err) => show(errorMessage(err)))
  }, [show])

  useEffect(() => {
    load()
  }, [load])

  async function handleDelete(evt: CommunityEvent) {
    if (
      !(await confirm({
        title: `Hapus event "${evt.title}"?`,
        description:
          'Event yang belum memiliki riwayat peserta akan dihapus permanen. Untuk event yang sudah memiliki peserta, ubah status menjadi Dibatalkan melalui tombol Ubah agar proses pengembalian dana berjalan.',
        confirmLabel: 'Hapus event',
        tone: 'danger',
      }))
    ) {
      return
    }
    setBusyId(evt.id)
    try {
      await api(`/admin/events/${evt.id}`, { method: 'DELETE' })
      load()
      show(`Event "${evt.title}" berhasil dihapus.`)
    } catch (err) {
      show(errorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  async function openFlyer(event: CommunityEvent) {
    try {
      const full = await api<CommunityEvent>(`/admin/events/${event.slug}`)
      setFlyerEvent(full)
    } catch {
      setFlyerEvent(event)
    }
  }

  async function openEdit(event: CommunityEvent) {
    try {
      const full = await api<CommunityEvent>(`/admin/events/${event.slug}`)
      setEditingEvent(full)
    } catch {
      setEditingEvent(event)
    }
    setEditorOpen(true)
  }

  const activeCount = events.filter((e) => e.status === 'published').length
  const totalGuests = events.reduce((sum, e) => sum + (e.totalRegistered || 0), 0)

  return (
    <section className="live-admin-section">
      <div className="admin-page-header" style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '12px' }}>
        <button
          type="button"
          className="button button-create"
          onClick={() => {
            setEditingEvent(null)
            setEditorOpen(true)
          }}
        >
          <Plus size={15} /> Buat Event Baru
        </button>
      </div>

      <div className="admin-kpi-grid" style={{ marginBottom: '20px' }}>
        <div className="admin-kpi-card">
          <div className="admin-kpi-head"><span>TOTAL EVENT</span><CalendarDays size={16} /></div>
          <div className="admin-kpi-val">{events.length}</div>
          <p className="admin-kpi-desc">Diselenggarakan studio</p>
        </div>
        <div className="admin-kpi-card">
          <div className="admin-kpi-head"><span>EVENT DIBUKA</span><CalendarCheck2 size={16} /></div>
          <div className="admin-kpi-val" style={{ color: 'var(--color-primary)' }}>{activeCount}</div>
          <p className="admin-kpi-desc">Buka pendaftaran publik</p>
        </div>
        <div className="admin-kpi-card">
          <div className="admin-kpi-head"><span>PESERTA TERDAFTAR</span><Users size={16} /></div>
          <div className="admin-kpi-val">{totalGuests}</div>
          <p className="admin-kpi-desc">Calon pelanggan & member</p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: '16px' }}>
        {events.map((evt) => (
          <div key={evt.id} className="panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '18px' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                <span
                  className={`tag ${
                    evt.status === 'published'
                      ? 'tag-green'
                      : evt.status === 'completed'
                        ? 'tag-blue'
                        : evt.status === 'cancelled'
                          ? 'tag-red'
                          : 'tag-gold'
                  }`}
                >
                  {evt.status === 'published'
                    ? 'Pendaftaran Dibuka'
                    : evt.status === 'completed'
                      ? 'Selesai'
                      : evt.status === 'cancelled'
                        ? 'Dibatalkan'
                        : 'Draf'}
                </span>
                <span style={{ fontSize: '12px', color: 'var(--color-muted)', fontWeight: 700 }}>
                  {formatDate(evt.startDate, { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
              </div>
              <h3 style={{ margin: '6px 0', fontSize: '1.15rem' }}>{evt.title}</h3>
              <p style={{ margin: '0 0 10px', fontSize: '0.85rem', color: 'var(--color-muted)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <MapPin size={14} style={{ color: 'var(--color-primary)' }} /> {evt.locationName}
              </p>
              <div style={{ display: 'flex', gap: '12px', fontSize: '12px', color: 'var(--color-muted)', marginBottom: '14px' }}>
                <span><strong>{evt.activityCount || 1}</strong> Sesi Kelas</span>
                <span>·</span>
                <span><strong>{evt.totalRegistered || 0}</strong> Peserta Terdaftar</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid var(--color-border)', paddingTop: '12px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="button button-teal"
                style={{ flex: 1, padding: '6px 10px', fontSize: '12px', minHeight: '38px' }}
                onClick={() => void openFlyer(evt)}
              >
                <QrCode size={14} /> Brosur & QR
              </button>
              <button
                type="button"
                className="button button-outline"
                style={{ padding: '6px 10px', fontSize: '12px', minHeight: '38px' }}
                onClick={() => setRosterEvent(evt)}
              >
                <Users size={14} /> Roster
              </button>
              <button
                type="button"
                className="button button-outline"
                aria-label={`Ubah event ${evt.title}`}
                title="Ubah event"
                style={{ padding: '6px 8px', fontSize: '12px', minHeight: '38px' }}
                disabled={busyId === evt.id}
                onClick={() => void openEdit(evt)}
              >
                <Edit3 size={14} />
              </button>
              <button
                type="button"
                className="button button-outline admin-event-delete-btn"
                aria-label={`Hapus event ${evt.title}`}
                title={
                  (evt.totalRegistered || 0) > 0
                    ? 'Event memiliki peserta terdaftar. Ubah status menjadi Dibatalkan lewat tombol Ubah.'
                    : 'Hapus event'
                }
                style={{ padding: '6px 8px', fontSize: '12px', minHeight: '38px' }}
                disabled={busyId === evt.id || (evt.totalRegistered || 0) > 0}
                onClick={() => void handleDelete(evt)}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
        {!events.length && (
          <div className="panel" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px' }}>
            <p style={{ color: '#64748b' }}>Belum ada event komunitas luar studio. Klik tombol Buat Event Baru untuk memulai.</p>
          </div>
        )}
      </div>

      {editorOpen && (
        <EventEditorDialog
          event={editingEvent}
          onClose={() => setEditorOpen(false)}
          onSaved={load}
          show={show}
        />
      )}
      {flyerEvent && (
        <EventFlyerModal
          event={flyerEvent}
          onClose={() => setFlyerEvent(null)}
          show={show}
        />
      )}
      {rosterEvent && (
        <EventRosterDialog
          event={rosterEvent}
          timezone={timezone}
          onClose={() => setRosterEvent(null)}
          show={show}
        />
      )}
    </section>
  )
}
