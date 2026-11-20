import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { api } from '../../shared/api'
import { errorMessage } from '../../shared/errors'
import { StudioPicture } from '../../shared/components/StudioPicture'

export function ResetPasswordPage({
  go,
  show,
}: {
  go: (path: string) => void
  show: (message: string) => void
}) {
  const [token] = useState(() => new URLSearchParams(window.location.search).get('token')?.trim() ?? '')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (window.location.search.includes('token=')) {
      window.history.replaceState({}, '', '/reset-sandi')
    }
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token) {
      show('Tautan pengaturan ulang kata sandi tidak lengkap. Minta tautan baru.')
      return
    }
    if (newPassword !== confirmPassword) {
      show('Konfirmasi kata sandi baru tidak cocok.')
      return
    }
    setBusy(true)
    try {
      const res = await api<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword },
      })
      setDone(true)
      show(res.message || 'Kata sandi berhasil diperbarui.')
    } catch (error) {
      show(errorMessage(error, 'Tautan tidak valid atau sudah kedaluwarsa.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login-page">
      <div className="login-visual">
        <StudioPicture
          src="/images/yoga-class.jpg"
          alt="Sudut ruang yoga kayu jati Bali dengan gulungan matras hijau sage dan jendela taman tropis"
        />
      </div>
      <div className="login-content">
        <button className="back-link" type="button" onClick={() => go('/masuk')}>
          <ArrowRight size={16} /> Kembali ke halaman masuk
        </button>
        <h1>Buat Kata Sandi Baru</h1>

        {done ? (
          <div className="panel" role="status" style={{ padding: '20px', display: 'grid', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}>
              <CheckCircle2 size={18} /> Kata Sandi Diperbarui
            </div>
            <p style={{ margin: 0 }}>
              Kata sandi baru telah disimpan dan semua sesi login lama Anda sudah dicabut demi keamanan.
            </p>
            <button className="button button-primary" type="button" onClick={() => go('/masuk')}>
              Masuk sekarang <ArrowRight size={16} />
            </button>
          </div>
        ) : !token ? (
          <div className="panel" role="alert" style={{ padding: '20px', display: 'grid', gap: '12px' }}>
            <p style={{ margin: 0 }}>
              Tautan pengaturan ulang kata sandi tidak valid atau sudah hilang. Silakan ajukan permintaan baru.
            </p>
            <button className="button button-primary" type="button" onClick={() => go('/lupa-sandi')}>
              Minta tautan baru
            </button>
          </div>
        ) : (
          <form className="live-form" onSubmit={(e) => void handleSubmit(e)}>
            <p style={{ margin: '0 0 8px' }}>Gunakan kata sandi kuat minimal 12 karakter.</p>
            <label>
              Kata sandi baru
              <input
                type="password"
                minLength={12}
                maxLength={128}
                required
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </label>
            <label>
              Ulangi kata sandi baru
              <input
                type="password"
                minLength={12}
                maxLength={128}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </label>
            <button className="button button-primary full-width" disabled={busy}>
              {busy ? 'Menyimpan...' : 'Simpan kata sandi baru'} <ArrowRight size={16} />
            </button>
          </form>
        )}
      </div>
    </main>
  )
}
