import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Archive, Clock, Eye, EyeOff, Pencil, Plus, RotateCcw, Users } from 'lucide-react'
import { api, type AdminClassType } from '../../shared/api'
import { AdminPageHeader } from '../../shared/components/AdminPageHeader'
import { AdminStateBox } from '../../shared/components/AdminStateBox'
import { AdminTabBar, type AdminTabItem } from '../../shared/components/AdminTabBar'
import { useConfirm } from '../../shared/confirm-context'
import { money } from '../../shared/format'
import { ClassTypeDialog } from './class-types/ClassTypeDialog'
import { type ClassForm, type PanelProps, blankClass, errorMessage, levelLabel } from './management-common'

type ArchiveTab = 'active' | 'archived'

const ARCHIVE_TABS: AdminTabItem<ArchiveTab>[] = [
  { id: 'active', label: 'Jenis Kelas Aktif' },
  { id: 'archived', label: 'Arsip' },
]

export function AdminClassTypesPanel({ show, onChanged }: PanelProps & { onChanged: () => void }) {
  const confirm = useConfirm()
  const [view, setView] = useState<ArchiveTab>('active')
  const [rows, setRows] = useState<AdminClassType[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState<ClassForm>(blankClass)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (mode: ArchiveTab = view) => {
    setLoading(true)
    try {
      setRows(await api<AdminClassType[]>(`/admin/class-types?archived=${mode}`))
    } finally {
      setLoading(false)
    }
  }, [view])

  useEffect(() => {
    void load(view).catch((error) => show(errorMessage(error)))
  }, [load, view, show])

  function edit(row: AdminClassType) {
    setEditing(row.id)
    setForm({
      title: row.title,
      category: row.category,
      level: row.level,
      description: row.description,
      durationMinutes: row.duration_minutes,
      defaultCapacity: row.default_capacity,
      defaultPriceIdr: row.default_price_idr,
    })
    setDialogOpen(true)
  }

  function closeDialog() {
    setDialogOpen(false)
    setEditing(null)
    setForm(blankClass)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    try {
      await api(`/admin/class-types${editing ? `/${editing}` : ''}`, {
        method: editing ? 'PATCH' : 'POST',
        body: {
          ...form,
          title: form.title.trim(),
          category: form.category.trim(),
          description: form.description.trim(),
        },
      })
      closeDialog()
      await load('active')
      setView('active')
      onChanged()
      show('Jenis kelas tersimpan.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function toggleStatus(row: AdminClassType) {
    const nextActive = !row.active
    if (!nextActive) {
      const ok = await confirm({
        title: `Nonaktifkan jenis kelas "${row.title}"?`,
        description:
          'Kelas ini akan disembunyikan dari halaman publik dan tidak dapat dipilih untuk jadwal baru. Riwayat sesi dan booking lama tetap utuh.',
        confirmLabel: 'Nonaktifkan',
        tone: 'primary',
      })
      if (!ok) return
    }
    setBusy(true)
    try {
      await api(`/admin/class-types/${row.id}/status`, {
        method: 'PATCH',
        body: { active: nextActive },
      })
      await load(view)
      onChanged()
      show(nextActive ? `Jenis kelas "${row.title}" diaktifkan kembali.` : `Jenis kelas "${row.title}" dinonaktifkan.`)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function archiveRow(row: AdminClassType) {
    const ok = await confirm({
      title: `Arsipkan jenis kelas "${row.title}"?`,
      description:
        'Jenis kelas akan dipindahkan ke Arsip tanpa merusak laporan keuangan maupun riwayat sesi terdahulu. Anda dapat memulihkannya kembali dari tab Arsip.',
      confirmLabel: 'Arsipkan jenis kelas',
      tone: 'danger',
    })
    if (!ok) return
    setBusy(true)
    try {
      await api(`/admin/class-types/${row.id}`, { method: 'DELETE' })
      await load(view)
      onChanged()
      show(`Jenis kelas "${row.title}" dipindahkan ke Arsip.`)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function restoreRow(row: AdminClassType) {
    setBusy(true)
    try {
      await api(`/admin/class-types/${row.id}/restore`, { method: 'POST' })
      await load(view)
      onChanged()
      show(`Jenis kelas "${row.title}" berhasil dipulihkan.`)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="admin-workspace">
      <AdminPageHeader
        actions={
          <button
            type="button"
            className="button button-create"
            onClick={() => {
              setEditing(null)
              setForm(blankClass)
              setDialogOpen(true)
            }}
          >
            <Plus size={15} aria-hidden="true" /> Tambah Jenis Kelas
          </button>
        }
      />

      <div style={{ marginBottom: '16px' }}>
        <AdminTabBar
          items={ARCHIVE_TABS}
          activeId={view}
          ariaLabel="Filter status jenis kelas"
          onChange={setView}
        />
      </div>

      <ClassTypeDialog
        open={dialogOpen}
        editing={editing}
        form={form}
        setForm={setForm}
        busy={busy}
        onClose={closeDialog}
        onSave={(event) => void save(event)}
      />

      {loading ? (
        <AdminStateBox variant="loading" message="Memuat daftar jenis kelas..." />
      ) : (
        <div className="admin-entity-grid admin-class-grid">
          {rows.map((row) => {
            const levelSeg =
              row.level === 'beginner' ? 'seg-blue' : row.level === 'intermediate_1' ? 'seg-teal' : 'seg-violet'
            const isArchived = Boolean(row.deleted_at)
            const isInactive = row.active === false
            return (
              <article
                className={`panel admin-record admin-class-card tier-${row.level}${isInactive || isArchived ? ' is-inactive' : ''}`}
                key={row.id}
              >
                <div className="admin-class-card-body">
                  <div className="admin-class-card-top">
                    <div className="saas-split-badge">
                      <span className="saas-split-segment seg-ink">{row.category.toUpperCase()}</span>
                      <span className={`saas-split-segment ${levelSeg}`}>{levelLabel[row.level]}</span>
                    </div>
                    {isArchived ? (
                      <span className="admin-archive-badge">Diarsipkan</span>
                    ) : isInactive ? (
                      <span className="tag tag-gold">Nonaktif</span>
                    ) : null}
                  </div>
                  <h3 className="admin-class-card-title">{row.title}</h3>
                  {row.description ? (
                    <p className="admin-class-card-desc">{row.description}</p>
                  ) : (
                    <p className="admin-class-card-desc is-empty">Tidak ada deskripsi</p>
                  )}
                  <div className="admin-class-card-specs">
                    <span><Clock size={14} aria-hidden="true" /> {row.duration_minutes} menit</span>
                    <span className="admin-class-spec-div" aria-hidden="true">|</span>
                    <span><Users size={14} aria-hidden="true" /> {row.default_capacity} kursi</span>
                  </div>
                </div>
                <div className="admin-class-card-bottom">
                  <div className="admin-class-price-block">
                    <span className="admin-class-price-label">Tarif Bawaan</span>
                    <span className="admin-class-price">{money(row.default_price_idr)}</span>
                  </div>
                  <div className="admin-class-actions">
                    {isArchived ? (
                      <button
                        type="button"
                        className="button button-outline admin-class-edit-btn"
                        disabled={busy}
                        onClick={() => void restoreRow(row)}
                      >
                        <RotateCcw size={14} aria-hidden="true" /> Pulihkan
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="button button-outline admin-class-edit-btn"
                          disabled={busy}
                          onClick={() => edit(row)}
                        >
                          <Pencil size={14} aria-hidden="true" /> Ubah
                        </button>
                        <button
                          type="button"
                          className="button button-outline admin-class-icon-btn"
                          aria-label={isInactive ? `Aktifkan ${row.title}` : `Nonaktifkan ${row.title}`}
                          title={isInactive ? 'Aktifkan kembali' : 'Nonaktifkan'}
                          disabled={busy}
                          onClick={() => void toggleStatus(row)}
                        >
                          {isInactive ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />}
                        </button>
                        <button
                          type="button"
                          className="button button-outline admin-class-icon-btn danger"
                          aria-label={`Arsipkan ${row.title}`}
                          title="Arsipkan jenis kelas"
                          disabled={busy}
                          onClick={() => void archiveRow(row)}
                        >
                          <Archive size={15} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
          {!rows.length && (
            <div style={{ gridColumn: '1 / -1' }}>
              <AdminStateBox
                variant="empty"
                message={view === 'archived' ? 'Belum ada jenis kelas di arsip.' : 'Belum ada jenis kelas aktif.'}
              />
            </div>
          )}
        </div>
      )}
    </section>
  )
}
