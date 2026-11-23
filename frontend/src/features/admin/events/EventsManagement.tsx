import { useCallback, useEffect, useState } from 'react'
import { Archive, CalendarCheck2, CalendarDays, Edit3, MapPin, Plus, QrCode, RotateCcw, Users } from 'lucide-react'
import { api } from '../../../shared/api'
import { AdminPageHeader } from '../../../shared/components/AdminPageHeader'
import { AdminStateBox } from '../../../shared/components/AdminStateBox'
import { AdminTabBar, type AdminTabItem } from '../../../shared/components/AdminTabBar'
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

type ArchiveTab = 'active' | 'archived'

const ARCHIVE_TABS: AdminTabItem<ArchiveTab>[] = [
  { id: 'active', label: 'Event Aktif' },
  { id: 'archived', label: 'Arsip' },
]

export function EventsManagement({ timezone, show }: Props) {
  const confirm = useConfirm()
  const [view, setView] = useState<ArchiveTab>('active')
  const [events, setEvents] = useState<CommunityEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState<CommunityEvent | null>(null)
  const [flyerEvent, setFlyerEvent] = useState<CommunityEvent | null>(null)
  const [rosterEvent, setRosterEvent] = useState<CommunityEvent | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(
    (mode: ArchiveTab = view) => {
      setLoading(true)
      void api<CommunityEvent[]>(`/admin/events?archived=${mode}`)
        .then(setEvents)
        .catch((err) => show(errorMessage(err)))
        .finally(() => setLoading(false))
    },
    [show, view],
  )

  useEffect(() => {
    load(view)
  }, [load, view])

  async function handleArchive(evt: CommunityEvent) {
    if (
      !(await confirm({
        title: `Arsipkan event "${evt.title}"?`,
        description:
          'Event akan dipindahkan ke Arsip tanpa merusak riwayat peserta maupun laporan transaksi. Anda dapat memulihkannya kembali dari tab Arsip.',
        confirmLabel: 'Arsipkan event',
        tone: 'danger',
      }))
    ) {
      return
    }
    setBusyId(evt.id)
    try {
      await api(`/admin/events/${evt.id}`, { method: 'DELETE' })
      load(view)
      show(`Event "${evt.title}" dipindahkan ke Arsip.`)
    } catch (err) {
      show(errorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  async function handleRestore(evt: CommunityEvent) {
    setBusyId(evt.id)
    try {
      await api(`/admin/events/${evt.id}/restore`, { method: 'POST' })
      load(view)
      show(`Event "${evt.title}" berhasil dipulihkan.`)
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
      <AdminPageHeader
        actions={
          <button
            type="button"
            className="button button-create"
            onClick={() => {
              setEditingEvent(null)
              setEditorOpen(true)
            }}
          >
            <Plus size={15} aria-hidden="true" /> Buat Event Baru
          </button>
        }
      />

      <div style={{ marginBottom: '16px' }}>
        <AdminTabBar
          items={ARCHIVE_TABS}
          activeId={view}
          ariaLabel="Filter status event komunitas"
          onChange={setView}
        />
      </div>

      {view === 'active' && (
        <div className="admin-kpi-grid" style={{ marginBottom: '20px' }}>
          <div className="admin-kpi-card">
            <div className="admin-kpi-head"><span>TOTAL EVENT</span><CalendarDays size={16} aria-hidden="true" /></div>
            <div className="admin-kpi-val">{events.length}</div>
            <p className="admin-kpi-desc">Diselenggarakan studio</p>
          </div>
          <div className="admin-kpi-card">
            <div className="admin-kpi-head"><span>EVENT DIBUKA</span><CalendarCheck2 size={16} aria-hidden="true" /></div>
            <div className="admin-kpi-val" style={{ color: 'var(--color-primary)' }}>{activeCount}</div>
            <p className="admin-kpi-desc">Buka pendaftaran publik</p>
          </div>
          <div className="admin-kpi-card">
            <div className="admin-kpi-head"><span>PESERTA TERDAFTAR</span><Users size={16} aria-hidden="true" /></div>
            <div className="admin-kpi-val">{totalGuests}</div>
            <p className="admin-kpi-desc">Calon pelanggan & member</p>
          </div>
        </div>
      )}

      {loading ? (
        <AdminStateBox variant="loading" message="Memuat daftar event komunitas..." />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: '16px' }}>
          {events.map((evt) => {
            const isArchived = Boolean(evt.deletedAt)
            return (
              <div key={evt.id} className="panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '18px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '8px' }}>
                    {isArchived ? (
                      <span className="admin-archive-badge">Diarsipkan</span>
                    ) : (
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
                    )}
                    <span style={{ fontSize: '12px', color: 'var(--color-muted)', fontWeight: 700 }}>
                      {formatDate(evt.startDate, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                  </div>
                  <h3 style={{ margin: '6px 0', fontSize: '1.15rem' }}>{evt.title}</h3>
                  <p style={{ margin: '0 0 10px', fontSize: '0.85rem', color: 'var(--color-muted)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <MapPin size={14} style={{ color: 'var(--color-primary)' }} aria-hidden="true" /> {evt.locationName}
                  </p>
                  <div style={{ display: 'flex', gap: '12px', fontSize: '12px', color: 'var(--color-muted)', marginBottom: '14px' }}>
                    <span><strong>{evt.activityCount || 1}</strong> Sesi Kelas</span>
                    <span>·</span>
                    <span><strong>{evt.totalRegistered || 0}</strong> Peserta Terdaftar</span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid var(--color-border)', paddingTop: '12px', flexWrap: 'wrap' }}>
                  {isArchived ? (
                    <>
                      <button
                        type="button"
                        className="button button-outline"
                        style={{ flex: 1, minHeight: '44px' }}
                        onClick={() => setRosterEvent(evt)}
                      >
                        <Users size={15} aria-hidden="true" /> Riwayat Roster
                      </button>
                      <button
                        type="button"
                        className="button button-primary"
                        style={{ flex: 1, minHeight: '44px' }}
                        disabled={busyId === evt.id}
                        onClick={() => void handleRestore(evt)}
                      >
                        <RotateCcw size={15} aria-hidden="true" /> Pulihkan
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="button button-teal"
                        style={{ flex: '1 1 120px', minHeight: '44px', fontSize: '13px' }}
                        onClick={() => void openFlyer(evt)}
                      >
                        <QrCode size={15} aria-hidden="true" /> Brosur & QR
                      </button>
                      <button
                        type="button"
                        className="button button-outline"
                        style={{ minHeight: '44px', fontSize: '13px' }}
                        onClick={() => setRosterEvent(evt)}
                      >
                        <Users size={15} aria-hidden="true" /> Roster
                      </button>
                      <button
                        type="button"
                        className="button button-outline"
                        aria-label={`Ubah event ${evt.title}`}
                        title="Ubah event"
                        style={{ minWidth: '44px', minHeight: '44px', padding: '0 10px' }}
                        disabled={busyId === evt.id}
                        onClick={() => void openEdit(evt)}
                      >
                        <Edit3 size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="button button-outline admin-event-delete-btn"
                        aria-label={`Arsipkan event ${evt.title}`}
                        title="Arsipkan event"
                        style={{ minWidth: '44px', minHeight: '44px', padding: '0 10px' }}
                        disabled={busyId === evt.id}
                        onClick={() => void handleArchive(evt)}
                      >
                        <Archive size={15} aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
          {!events.length && (
            <div style={{ gridColumn: '1 / -1' }}>
              <AdminStateBox
                variant="empty"
                message={
                  view === 'archived'
                    ? 'Belum ada event komunitas di arsip.'
                    : 'Belum ada event komunitas. Klik Buat Event Baru untuk memulai.'
                }
              />
            </div>
          )}
        </div>
      )}

      {editorOpen && (
        <EventEditorDialog
          event={editingEvent}
          onClose={() => setEditorOpen(false)}
          onSaved={() => load('active')}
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
