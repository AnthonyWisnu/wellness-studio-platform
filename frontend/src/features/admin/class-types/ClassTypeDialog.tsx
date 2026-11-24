import type { FormEvent } from 'react'
import { Check } from 'lucide-react'
import { CurrencyInput } from '../../../shared/components/CurrencyInput'
import { AdminDialog } from '../AdminDialog'
import { type ClassForm, levelLabel } from '../management-common'

type Props = {
  open: boolean
  editing: string | null
  form: ClassForm
  setForm: (next: ClassForm) => void
  busy: boolean
  onClose: () => void
  onSave: (event: FormEvent<HTMLFormElement>) => void
}

export function ClassTypeDialog({ open, editing, form, setForm, busy, onClose, onSave }: Props) {
  return (
    <AdminDialog open={open} title={editing ? 'Ubah jenis kelas' : 'Tambah jenis kelas'} onClose={onClose}>
      <form className="live-form admin-dialog-form" onSubmit={onSave}>
        <h3>{editing ? 'Ubah jenis kelas' : 'Tambah jenis kelas'}</h3>
        <label>
          Nama kelas
          <input
            required
            minLength={2}
            maxLength={120}
            value={form.title}
            onChange={(event) => setForm({ ...form, title: event.target.value })}
          />
        </label>
        <div className="live-form-grid">
          <label>
            Kategori
            <input
              required
              minLength={2}
              maxLength={80}
              value={form.category}
              onChange={(event) => setForm({ ...form, category: event.target.value })}
            />
          </label>
          <label>
            Tingkat
            <select
              value={form.level}
              onChange={(event) => setForm({ ...form, level: event.target.value as ClassForm['level'] })}
            >
              {Object.entries(levelLabel).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Deskripsi
          <textarea
            rows={3}
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
          />
        </label>
        <div className="live-form-grid">
          <label>
            Durasi (menit)
            <input
              type="number"
              required
              min={15}
              max={480}
              value={form.durationMinutes}
              onChange={(event) => setForm({ ...form, durationMinutes: Number(event.target.value) })}
            />
          </label>
          <label>
            Kapasitas bawaan
            <input
              type="number"
              required
              min={1}
              max={500}
              value={form.defaultCapacity}
              onChange={(event) => setForm({ ...form, defaultCapacity: Number(event.target.value) })}
            />
          </label>
        </div>
        <label>
          Harga satuan bawaan (Rp)
          <CurrencyInput
            required
            min={0}
            value={form.defaultPriceIdr}
            onChange={(defaultPriceIdr) => setForm({ ...form, defaultPriceIdr })}
          />
        </label>
        <div className="admin-form-actions">
          <button className="button button-create" disabled={busy}>
            <Check size={15} /> Simpan Kelas
          </button>
          {editing && (
            <button type="button" className="button button-text" onClick={onClose}>
              Batal Ubah
            </button>
          )}
        </div>
      </form>
    </AdminDialog>
  )
}
