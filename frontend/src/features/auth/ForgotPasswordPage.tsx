import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, MailCheck } from 'lucide-react'
import { api } from '../../shared/api'
import { errorMessage } from '../../shared/errors'
import { StudioPicture } from '../../shared/components/StudioPicture'

export function ForgotPasswordPage({
  go,
  show,
}: {
  go: (path: string) => void
  show: (message: string) => void
}) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [submittedMessage, setSubmittedMessage] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const clean = email.trim()
    if (!clean) return
    setBusy(true)
    try {
      const res = await api<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: { email: clean },
      })
      setSubmittedMessage(
        res.message ||
          'Jika email tersebut terdaftar dan aktif, tautan pengaturan ulang kata sandi telah dikirim.',
      )
    } catch (error) {
      show(errorMessage(error, 'Permintaan lupa kata sandi belum dapat diproses.'))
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
          <ArrowLeft size={16} /> Kembali ke halaman masuk
        </button>
        <h1>Atur Ulang Kata Sandi</h1>
        <p>Masukkan alamat email akun Anda untuk menerima tautan pengaturan ulang kata sandi.</p>

        {submittedMessage ? (
          <div className="panel" role="status" style={{ padding: '20px', display: 'grid', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}>
              <MailCheck size={18} /> Periksa Kotak Masuk Email Anda
            </div>
            <p style={{ margin: 0 }}>{submittedMessage}</p>
            <p className="live-note" style={{ margin: 0 }}>
              Tautan hanya berlaku satu kali dan kedaluwarsa otomatis. Cek juga folder Spam/Promosi jika belum masuk dalam 2 menit.
            </p>
            <button className="button button-primary" type="button" onClick={() => go('/masuk')}>
              Kembali ke Masuk
            </button>
          </div>
        ) : (
          <form className="live-form" onSubmit={(e) => void handleSubmit(e)}>
            <label>
              Email terdaftar
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
              />
            </label>
            <button className="button button-primary full-width" disabled={busy || !email.trim()}>
              {busy ? 'Mengirim tautan...' : 'Kirim tautan atur ulang'} <ArrowRight size={16} />
            </button>
          </form>
        )}
      </div>
    </main>
  )
}
