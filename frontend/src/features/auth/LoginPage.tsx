import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { StudioPicture } from '../../shared/components/StudioPicture'
import { formatDurationMinutes } from '../../shared/format'

type LoginProps = {
  authMode: 'login' | 'register'
  setAuthMode: (mode: 'login' | 'register') => void
  busy: boolean
  authenticate: (event: FormEvent<HTMLFormElement>) => void
  go: (path: string) => void
  cancellationCutoffMinutes?: number
}

export function LoginPage({
  authMode,
  setAuthMode,
  busy,
  authenticate,
  go,
  cancellationCutoffMinutes = 60,
}: LoginProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false)

  return (
    <main className="login-page">
      <div className="login-visual">
        <StudioPicture
          src="/images/yoga-class.jpg"
          alt="Sudut ruang yoga kayu jati Bali dengan gulungan matras hijau sage dan jendela taman tropis"
        />
      </div>
      <div className="login-content">
        <button type="button" className="back-link" onClick={() => go('/')}>
          <ArrowLeft size={16} /> Kembali ke beranda
        </button>
        <h1>{authMode === 'login' ? 'Selamat Datang Kembali.' : 'Mulai Perjalanan Anda.'}</h1>
        <p>Masuk atau buat akun untuk mengelola jadwal dan paket membership.</p>

        <form className="live-form" onSubmit={(event) => void authenticate(event)}>
          {authMode === 'register' && (
            <label>
              Nama lengkap
              <input name="fullName" minLength={2} required autoComplete="name" />
            </label>
          )}
          <label>
            Email
            <input
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </label>
          <label>
            Kata sandi
            <input
              name="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={authMode === 'register' ? 12 : undefined}
              required
              autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
            />
          </label>
          {authMode === 'register' && (
            <>
              <label className="live-checkbox">
                <input
                  type="checkbox"
                  name="acceptedTerms"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  required
                />{' '}
                Saya telah membaca dan menyetujui{' '}
                <a href="/syarat-ketentuan" target="_blank" rel="noopener noreferrer">
                  Syarat &amp; Ketentuan
                </a>{' '}
                (termasuk kebijakan pembatalan {formatDurationMinutes(cancellationCutoffMinutes)} sebelum kelas dan refund ke wallet).
              </label>
              <label className="live-checkbox">
                <input
                  type="checkbox"
                  name="acceptedPrivacy"
                  checked={acceptedPrivacy}
                  onChange={(e) => setAcceptedPrivacy(e.target.checked)}
                  required
                />{' '}
                Saya menyetujui pemrosesan data pribadi sesuai{' '}
                <a href="/kebijakan-privasi" target="_blank" rel="noopener noreferrer">
                  Kebijakan Privasi
                </a>{' '}
                (UU PDP).
              </label>
            </>
          )}
          <button
            className="button button-primary full-width"
            disabled={busy || (authMode === 'register' && (!acceptedTerms || !acceptedPrivacy))}
          >
            {busy ? 'Memproses...' : authMode === 'login' ? 'Masuk' : 'Daftar dan masuk'}{' '}
            <ArrowRight size={16} />
          </button>
        </form>

        <div className="login-aux-links">
          <button
            type="button"
            className="live-switch"
            onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
          >
            {authMode === 'login' ? 'Belum punya akun? Daftar di sini' : 'Sudah punya akun? Masuk'}
          </button>

          {authMode === 'login' && (
            <button
              type="button"
              className="live-switch login-forgot-link"
              onClick={() => go('/lupa-sandi')}
            >
              Lupa kata sandi? Atur ulang lewat email
            </button>
          )}
        </div>

        <p className="live-note login-help-note">
          Tidak dapat mengakses email Anda? Hubungi meja resepsionis studio untuk bantuan verifikasi reset kata sandi.
        </p>
      </div>
    </main>
  )
}
