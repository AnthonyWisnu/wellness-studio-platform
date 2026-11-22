import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Clock, Eye, EyeOff, Pencil, Plus, Trash2, Users } from 'lucide-react'
import { api, type AdminClassType } from '../../shared/api'
import { useConfirm } from '../../shared/confirm-context'
import { money } from '../../shared/format'
import { ClassTypeDialog } from './class-types/ClassTypeDialog'
import { type ClassForm, type PanelProps, blankClass, errorMessage, levelLabel } from './management-common'

export function AdminClassTypesPanel({ show, onChanged }: PanelProps & { onChanged: () => void }) {
  const confirm = useConfirm()
  const [rows, setRows] = useState<AdminClassType[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState<ClassForm>(blankClass)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => setRows(await api<AdminClassType[]>('/admin/class-types')), [])

  useEffect(() => {
    void load().catch((error) => show(errorMessage(error)))
  }, [load, show])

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
      await load()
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
      await load()
      onChanged()
      show(nextActive ? `Jenis kelas "${row.title}" diaktifkan kembali.` : `Jenis kelas "${row.title}" dinonaktifkan.`)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function remove(row: AdminClassType) {
    const ok = await confirm({
      title: `Hapus jenis kelas "${row.title}"?`,
      description:
        'Jenis kelas yang belum pernah dipakai pada sesi atau jadwal berulang akan dihapus permanen. Jika sudah pernah digunakan, nonaktifkan saja agar riwayat tidak rusak.',
      confirmLabel: 'Hapus jenis kelas',
      tone: 'danger',
    })
    if (!ok) return
    setBusy(true)
    try {
      await api(`/admin/class-types/${row.id}`, { method: 'DELETE' })
      await load()
      onChanged()
      show(`Jenis kelas "${row.title}" berhasil dihapus.`)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="admin-workspace">
      <div className="admin-workspace-head" style={{ justifyContent: 'flex-end', marginBottom: '10px' }}>
        <button
          className="button button-create"
          onClick={() => { setEditing(null); setForm(blankClass); setDialogOpen(true) }}
        >
          <Plus size={15} /> Tambah Jenis Kelas
        </button>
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

      <div className="admin-entity-grid admin-class-grid">
        {rows.map((row) => {
          const levelSeg =
            row.level === 'beginner' ? 'seg-blue' : row.level === 'intermediate_1' ? 'seg-teal' : 'seg-violet'
          const isInactive = row.active === false
          return (
            <article
              className={`panel admin-record admin-class-card tier-${row.level}${isInactive ? ' is-inactive' : ''}`}
              key={row.id}
            >
              <div className="admin-class-card-body">
                <div className="admin-class-card-top">
                  <div className="saas-split-badge">
                    <span className="saas-split-segment seg-ink">{row.category.toUpperCase()}</span>
                    <span className={`saas-split-segment ${levelSeg}`}>{levelLabel[row.level]}</span>
                  </div>
                  {isInactive && <span className="tag tag-gold">Nonaktif</span>}
                </div>
                <h3 className="admin-class-card-title">{row.title}</h3>
                {row.description ? (
                  <p className="admin-class-card-desc">{row.description}</p>
                ) : (
                  <p className="admin-class-card-desc is-empty">Tidak ada deskripsi</p>
                )}
                <div className="admin-class-card-specs">
                  <span><Clock size={14} /> {row.duration_minutes} menit</span>
                  <span className="admin-class-spec-div" aria-hidden="true">|</span>
                  <span><Users size={14} /> {row.default_capacity} kursi</span>
                </div>
              </div>
              <div className="admin-class-card-bottom">
                <div className="admin-class-price-block">
                  <span className="admin-class-price-label">Tarif Bawaan</span>
                  <span className="admin-class-price">{money(row.default_price_idr)}</span>
                </div>
                <div className="admin-class-actions">
                  <button
                    type="button"
                    className="button button-outline admin-class-edit-btn"
                    disabled={busy}
                    onClick={() => edit(row)}
                  >
                    <Pencil size={14} /> Ubah
                  </button>
                  <button
                    type="button"
                    className="button button-outline admin-class-icon-btn"
                    aria-label={isInactive ? `Aktifkan ${row.title}` : `Nonaktifkan ${row.title}`}
                    title={isInactive ? 'Aktifkan kembali' : 'Nonaktifkan'}
                    disabled={busy}
                    onClick={() => void toggleStatus(row)}
                  >
                    {isInactive ? <Eye size={14} /> : <EyeOff size={14} />}
                  </button>
                  <button
                    type="button"
                    className="button button-outline admin-class-icon-btn danger"
                    aria-label={`Hapus ${row.title}`}
                    title="Hapus jenis kelas"
                    disabled={busy}
                    onClick={() => void remove(row)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </article>
          )
        })}
        {!rows.length && (
          <div className="panel" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '36px' }}>
            <p style={{ margin: 0, color: 'var(--muted)' }}>Belum ada jenis kelas.</p>
          </div>
        )}
      </div>
    </section>
  )
}
