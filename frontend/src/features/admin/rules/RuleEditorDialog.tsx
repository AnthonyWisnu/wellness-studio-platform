import type { FormEvent } from 'react'
import { Pencil, Plus } from 'lucide-react'
import type { AdminClassType, AdminScheduleRule } from '../../../shared/api'
import { AdminDialog } from '../AdminDialog'
import { SessionFields } from '../SessionFields'
import { type Coach, type RuleForm, weekdays } from '../management-common'

type Props = {
  open: boolean
  editingRule: AdminScheduleRule | null
  form: RuleForm
  setForm: (next: RuleForm) => void
  classes: AdminClassType[]
  coaches: Coach[]
  busy: boolean
  onClose: () => void
  onSave: (event: FormEvent<HTMLFormElement>) => void
}

export function RuleEditorDialog({
  open,
  editingRule,
  form,
  setForm,
  classes,
  coaches,
  busy,
  onClose,
  onSave,
}: Props) {
  return (
    <AdminDialog
      open={open}
      title={editingRule ? 'Ubah aturan mingguan' : 'Tambah aturan mingguan'}
      description={
        editingRule
          ? 'Perubahan pelatih, jam, kapasitas, dan harga akan disinkronkan ke sesi mendatang yang belum dipesan.'
          : 'Sesi dibuat otomatis dalam rentang tanggal yang dipilih.'
      }
      onClose={onClose}
      wide
    >
      <form className="live-form admin-dialog-form" onSubmit={onSave}>
        <h3>{editingRule ? 'Edit aturan jadwal' : 'Tambah aturan'}</h3>
        <SessionFields
          form={form}
          setForm={(value) => setForm({ ...form, ...value })}
          classes={classes}
          coaches={coaches}
          withDate={false}
        />
        <div className="live-form-grid">
          <label>
            Hari
            <select
              value={form.isoWeekday}
              onChange={(event) => setForm({ ...form, isoWeekday: Number(event.target.value) })}
            >
              {weekdays.map((day, index) => (
                <option key={day} value={index + 1}>{day}</option>
              ))}
            </select>
          </label>
          <label>
            Mulai berlaku
            <input
              type="date"
              required
              disabled={Boolean(editingRule)}
              value={form.startsOn}
              onChange={(event) => setForm({ ...form, startsOn: event.target.value })}
            />
          </label>
        </div>
        <label>
          Sampai tanggal
          <input
            type="date"
            required
            disabled={Boolean(editingRule)}
            min={form.startsOn}
            value={form.endsOn}
            onChange={(event) => setForm({ ...form, endsOn: event.target.value })}
          />
        </label>
        <p>
          {editingRule
            ? 'Mengubah aturan ini memperbarui sesi aktif mendatang yang belum dibooking member.'
            : 'Sesi dibuat untuk tanggal hari ini dan setelahnya. Aturan lama tidak mengubah sesi yang sudah ada.'}
        </p>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button className="button button-create" disabled={busy || !classes.length || !coaches.length}>
            {editingRule ? <Pencil size={15} /> : <Plus size={15} />}{' '}
            {editingRule ? 'Simpan Perubahan' : 'Buat Aturan'}
          </button>
          {editingRule && (
            <button type="button" className="button button-outline" onClick={onClose}>
              Batal
            </button>
          )}
        </div>
      </form>
    </AdminDialog>
  )
}
