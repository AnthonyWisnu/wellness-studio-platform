import { useState, type FormEvent } from 'react'
import { Download, ShieldAlert, Trash2 } from 'lucide-react'
import { api } from '../../shared/api'
import { errorMessage } from '../../shared/errors'

type PrivacyDataCardProps = {
  show: (text: string) => void
  onAccountDeleted: () => void
}

export function PrivacyDataCard({ show, onAccountDeleted }: PrivacyDataCardProps) {
  const [exporting, setExporting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [showDeleteForm, setShowDeleteForm] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmText, setConfirmText] = useState('')

  async function handleExport() {
    setExporting(true)
    try {
      const payload = await api<Record<string, unknown>>('/me/privacy/export')
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `data-pribadi-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      show('Salinan data pribadi Anda berhasil diunduh.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setExporting(false)
    }
  }

  async function handleDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (confirmText.trim() !== 'HAPUS AKUN') {
      show('Ketik HAPUS AKUN secara tepat untuk mengonfirmasi.')
      return
    }
    setDeleting(true)
    try {
      await api('/me/privacy/delete-account', {
        method: 'POST',
        body: { password, confirmText: confirmText.trim() },
      })
      show('Akun dan data pribadi Anda telah dihapus serta dianonimisasi.')
      onAccountDeleted()
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section className="panel" style={{ marginTop: '20px', padding: '20px' }}>
      <span className="eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
        <ShieldAlert size={15} /> HAK DATA PRIBADI (UU PDP)
      </span>
      <p style={{ margin: '8px 0 14px', color: 'var(--color-muted)', fontSize: '14px', lineHeight: 1.6 }}>
        Anda dapat mengunduh salinan seluruh data pribadi yang tersimpan di akun Anda atau mengajukan
        penghapusan dan anonimisasi akun. Catatan keuangan yang diwajibkan hukum tetap disimpan dalam
        bentuk teranonimisasi.
      </p>

      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="button button-outline"
          disabled={exporting || deleting}
          onClick={() => void handleExport()}
        >
          <Download size={15} /> {exporting ? 'Menyiapkan data...' : 'Unduh Salinan Data (JSON)'}
        </button>
        <button
          type="button"
          className="button button-text live-danger"
          disabled={exporting || deleting}
          onClick={() => setShowDeleteForm((v) => !v)}
        >
          <Trash2 size={15} /> {showDeleteForm ? 'Batal Hapus Akun' : 'Hapus & Anonimisasi Akun'}
        </button>
      </div>

      {showDeleteForm && (
        <form
          className="live-form"
          onSubmit={(e) => void handleDelete(e)}
          style={{
            marginTop: '16px',
            paddingTop: '16px',
            borderTop: '1px solid var(--color-border)',
            maxWidth: '460px',
          }}
        >
          <p style={{ margin: '0 0 10px', fontSize: '13px', color: 'var(--color-muted)' }}>
            Penghapusan akun hanya dapat diproses bila tidak ada kelas mendatang, saldo dompet tersisa,
            atau pengajuan penarikan yang masih menunggu verifikasi. Tindakan ini permanen.
          </p>
          <label>
            Kata sandi saat ini
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <label>
            Ketik <strong>HAPUS AKUN</strong> untuk konfirmasi
            <input
              type="text"
              required
              placeholder="HAPUS AKUN"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
            />
          </label>
          <button
            type="submit"
            className="button button-outline live-danger"
            disabled={deleting || confirmText.trim() !== 'HAPUS AKUN' || !password}
          >
            <Trash2 size={15} /> {deleting ? 'Memproses penghapusan...' : 'Konfirmasi Hapus Akun Permanen'}
          </button>
        </form>
      )}
    </section>
  )
}
