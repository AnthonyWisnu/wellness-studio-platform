import { useState, type FormEvent } from 'react'
import { Check } from 'lucide-react'
import type { AdminLocker } from '../../../shared/api'
import { AdminDialog } from '../AdminDialog'

type Props = {
  locker: AdminLocker | null
  busy: boolean
  onClose: () => void
  onSave: (lockerId: string, nextCode: string) => Promise<void>
}

export function LockerEditDialog({ locker, busy, onClose, onSave }: Props) {
  const [code, setCode] = useState(locker?.code ?? '')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!locker) return
    await onSave(locker.id, code)
  }

  return (
    <AdminDialog
      open={Boolean(locker)}
      title={`Ubah Kode Loker ${locker?.code ?? ''}`}
      description="Ubah nomor atau label kompartemen loker. Huruf, angka, dan tanda hubung diperbolehkan."
      onClose={onClose}
    >
      <form className="live-form admin-dialog-form" onSubmit={(e) => void submit(e)}>
        <label>
          Kode loker baru
          <input
            required
            maxLength={32}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Contoh: A-01 atau VIP-05"
          />
        </label>
        <div className="admin-form-actions">
          <button className="button button-create" disabled={busy || !code.trim()}>
            <Check size={15} /> Simpan Kode
          </button>
          <button type="button" className="button button-text" onClick={onClose}>
            Batal
          </button>
        </div>
      </form>
    </AdminDialog>
  )
}
