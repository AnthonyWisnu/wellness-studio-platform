import { useEffect, useId, useState, type FormEvent } from 'react'
import { HeartPulse, Trash2 } from 'lucide-react'
import { api, type HealthProfile } from '../../shared/api'
import { localDateTime } from '../../shared/format'
import { errorMessage } from '../../shared/errors'
import { useConfirm } from '../../shared/confirm-context'

type HealthCardProps = {
  health: HealthProfile | null
  setHealth: (profile: HealthProfile | null) => void
  timezone: string
  healthRetentionDays?: number
  show: (text: string) => void
}

export function HealthCard({ health, setHealth, timezone, healthRetentionDays = 90, show }: HealthCardProps) {
  const privacyId = useId()
  const confirm = useConfirm()
  const [note, setNote] = useState(health?.note ?? '')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (health?.note !== undefined) {
      setNote(health?.note ?? '')
    }
  }, [health?.note])

  async function saveHealth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    try {
      const saved = await api<HealthProfile>('/me/health', {
        method: 'PUT',
        body: { note: note.trim(), consent },
      })
      setHealth(saved)
      setNote(saved.note ?? '')
      setConsent(false)
      show('Catatan kesehatan tersimpan untuk pelatih kelas Anda.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function deleteHealth() {
    if (
      !(await confirm({
        title: 'Hapus data kesehatan?',
        description:
          'Catatan kesehatan dan semua salinan pada kelas Anda akan dihapus. Tindakan ini tidak dapat dibatalkan.',
        confirmLabel: 'Hapus data',
        tone: 'danger',
      }))
    )
      return
    setBusy(true)
    try {
      await api('/me/health', { method: 'DELETE' })
      setHealth({ note: null, consentedAt: null, updatedAt: null })
      setNote('')
      setConsent(false)
      show('Catatan kesehatan dan snapshot kelas dihapus.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="panel live-form" onSubmit={(event) => void saveHealth(event)}>
      <span className="eyebrow">
        <HeartPulse size={15} /> CATATAN KESEHATAN OPSIONAL
      </span>
      <p id={privacyId}>
        Catatan ini bersifat opsional, disimpan terenkripsi, dan hanya dapat dibaca oleh pelatih
        kelas yang Anda ikuti saat sesi berlangsung. Snapshot kelas dihapus otomatis setelah masa
        retensi kesehatan ({healthRetentionDays} hari setelah kelas, terpisah dari arsip transaksi keuangan).
        Anda dapat mencabut persetujuan dan menghapus seluruh data kesehatan kapan saja.{' '}
        <a href="/persetujuan-kesehatan" target="_blank" rel="noopener noreferrer">
          Baca rincian persetujuan data kesehatan
        </a>
        .
      </p>
      <label>
        Catatan untuk pelatih
        <textarea
          value={note}
          maxLength={2000}
          rows={5}
          aria-describedby={privacyId}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Contoh: pernah cedera lutut kanan, membutuhkan gerakan rendah benturan"
          required
        />
      </label>
      <label className="live-checkbox">
        <input
          type="checkbox"
          aria-describedby={privacyId}
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          required
        />{' '}
        Saya setuju catatan ini digunakan oleh pelatih kelas yang saya ikuti.
      </label>
      <div className="live-profile-actions">
        <button className="button button-primary" disabled={busy || !consent || !note.trim()}>
          Simpan catatan
        </button>
        {health?.note && (
          <button
            className="button button-text live-danger"
            type="button"
            disabled={busy}
            onClick={() => void deleteHealth()}
          >
            <Trash2 size={15} /> Hapus semua data kesehatan
          </button>
        )}
      </div>
      {health?.updatedAt && (
        <small>Terakhir diperbarui: {localDateTime(health.updatedAt, timezone)}</small>
      )}
    </form>
  )
}
