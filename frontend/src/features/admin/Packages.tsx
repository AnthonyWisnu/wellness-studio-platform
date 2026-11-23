import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Archive, Check, Pencil, Plus, RotateCcw } from 'lucide-react'
import { api, type Actor, type AdminPackageOption } from '../../shared/api'
import { AdminPageHeader } from '../../shared/components/AdminPageHeader'
import { AdminStateBox } from '../../shared/components/AdminStateBox'
import { AdminTabBar, type AdminTabItem } from '../../shared/components/AdminTabBar'
import { useConfirm } from '../../shared/confirm-context'
import { money } from '../../shared/format'
import { AdminDialog } from './AdminDialog'
import { type PanelProps, errorMessage } from './management-common'
import { PackageBenefits } from './PackageBenefits'

type ArchiveTab = 'active' | 'archived'

const ARCHIVE_TABS: AdminTabItem<ArchiveTab>[] = [
  { id: 'active', label: 'Paket Aktif' },
  { id: 'archived', label: 'Arsip' },
]

export function AdminPackagesPanel({
  actor,
  show,
  onChanged,
}: PanelProps & { actor?: Actor; onChanged: () => void }) {
  const confirm = useConfirm()
  const canEditSiteContent =
    actor?.role === 'superadmin' || Boolean(actor?.permissions?.includes('studio_content'))
  const [view, setView] = useState<ArchiveTab>('active')
  const [rows, setRows] = useState<AdminPackageOption[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [durationMonths, setDurationMonths] = useState(1)
  const [priceIdr, setPriceIdr] = useState(0)
  const [active, setActive] = useState(true)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (mode: ArchiveTab = view) => {
    setLoading(true)
    try {
      setRows(await api<AdminPackageOption[]>(`/admin/package-options?archived=${mode}`))
    } finally {
      setLoading(false)
    }
  }, [view])

  useEffect(() => {
    void load(view).catch((error) => show(errorMessage(error)))
  }, [load, view, show])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    try {
      if (editing) {
        await api(`/admin/package-options/${editing}`, {
          method: 'PATCH',
          body: { priceIdr, active },
        })
      } else {
        await api('/admin/package-options', { method: 'POST', body: { durationMonths, priceIdr } })
      }
      setEditing(null)
      setDialogOpen(false)
      setDurationMonths(1)
      setPriceIdr(0)
      setActive(true)
      await load('active')
      setView('active')
      onChanged()
      show('Pilihan paket tersimpan.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function archivePackage(row: AdminPackageOption) {
    const ok = await confirm({
      title: `Arsipkan paket ${row.duration_months} bulan?`,
      description:
        'Paket akan disembunyikan dari daftar aktif namun seluruh riwayat transaksi pembelian tetap utuh. Anda dapat memulihkannya kapan saja dari tab Arsip.',
      confirmLabel: 'Arsipkan paket',
      tone: 'danger',
    })
    if (!ok) return
    setBusy(true)
    try {
      await api(`/admin/package-options/${row.id}`, { method: 'DELETE' })
      await load(view)
      onChanged()
      show(`Paket ${row.duration_months} bulan dipindahkan ke Arsip.`)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function restorePackage(row: AdminPackageOption) {
    setBusy(true)
    try {
      await api(`/admin/package-options/${row.id}/restore`, { method: 'POST' })
      await load(view)
      onChanged()
      show(`Paket ${row.duration_months} bulan berhasil dipulihkan.`)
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
              setDurationMonths(1)
              setPriceIdr(0)
              setActive(true)
              setDialogOpen(true)
            }}
          >
            <Plus size={15} aria-hidden="true" /> Tambah Pilihan Paket
          </button>
        }
      />

      <div style={{ marginBottom: '16px' }}>
        <AdminTabBar
          items={ARCHIVE_TABS}
          activeId={view}
          ariaLabel="Filter status paket member"
          onChange={setView}
        />
      </div>

      <AdminDialog
        open={dialogOpen}
        title={editing ? 'Ubah Pilihan Paket' : 'Tambah Pilihan Paket'}
        onClose={() => {
          setDialogOpen(false)
          setEditing(null)
          setDurationMonths(1)
          setPriceIdr(0)
          setActive(true)
        }}
      >
        <form className="live-form admin-dialog-form" onSubmit={(event) => void save(event)}>
          <h3>{editing ? 'Ubah pilihan paket' : 'Tambah pilihan paket'}</h3>
          <label>
            Durasi (bulan)
            <input
              type="number"
              min={1}
              max={36}
              required
              disabled={Boolean(editing)}
              value={durationMonths}
              onChange={(event) => setDurationMonths(Number(event.target.value))}
            />
          </label>
          <label>
            Harga paket (Rp)
            <input
              type="number"
              min={0}
              step={1}
              required
              value={priceIdr}
              onChange={(event) => setPriceIdr(Number(event.target.value))}
            />
          </label>
          {editing && (
            <label className="live-checkbox">
              <input
                type="checkbox"
                checked={active}
                onChange={(event) => setActive(event.target.checked)}
              />{' '}
              Tampilkan kepada pelanggan
            </label>
          )}
          <div className="admin-form-actions">
            <button className="button button-create" disabled={busy}>
              <Check size={15} aria-hidden="true" /> Simpan Paket
            </button>
            <button
              type="button"
              className="button button-text"
              onClick={() => {
                setEditing(null)
                setDurationMonths(1)
                setPriceIdr(0)
                setActive(true)
                setDialogOpen(false)
              }}
            >
              Batal
            </button>
          </div>
        </form>
      </AdminDialog>

      {loading ? (
        <AdminStateBox variant="loading" message="Memuat daftar paket member..." />
      ) : (
        <div className="admin-package-grid">
          {rows.map((row) => (
            <article className="panel admin-package-card" key={row.id}>
              <div>
                <div className="admin-package-card-head">
                  {row.deleted_at ? (
                    <span className="admin-archive-badge">Diarsipkan</span>
                  ) : row.active ? (
                    <span className="tag tag-green">Aktif</span>
                  ) : (
                    <span className="tag tag-gold">Disembunyikan</span>
                  )}
                </div>
                <h3>{row.duration_months} Bulan</h3>
                <p className="admin-package-card-price">{money(row.price_idr)}</p>
              </div>
              <div className="admin-package-card-footer">
                {row.deleted_at ? (
                  <button
                    type="button"
                    className="button button-outline"
                    disabled={busy}
                    onClick={() => void restorePackage(row)}
                  >
                    <RotateCcw size={14} aria-hidden="true" /> Pulihkan
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="button button-outline"
                      disabled={busy}
                      onClick={() => {
                        setEditing(row.id)
                        setDialogOpen(true)
                        setDurationMonths(row.duration_months)
                        setPriceIdr(row.price_idr)
                        setActive(row.active)
                      }}
                    >
                      <Pencil size={14} aria-hidden="true" /> Ubah
                    </button>
                    <button
                      type="button"
                      className="button button-outline admin-class-icon-btn danger"
                      aria-label={`Arsipkan paket ${row.duration_months} bulan`}
                      title="Arsipkan paket"
                      disabled={busy}
                      onClick={() => void archivePackage(row)}
                    >
                      <Archive size={15} aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}
          {!rows.length && (
            <div style={{ gridColumn: '1 / -1' }}>
              <AdminStateBox
                variant="empty"
                message={view === 'archived' ? 'Belum ada paket yang diarsipkan.' : 'Belum ada pilihan paket aktif.'}
              />
            </div>
          )}
        </div>
      )}

      {canEditSiteContent && <PackageBenefits show={show} onPublished={onChanged} />}
    </section>
  )
}
