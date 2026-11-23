import { useId, useMemo, useState, type FormEvent } from 'react'
import { Check, CheckCircle2, Eye, EyeOff, LockKeyhole, ShieldAlert } from 'lucide-react'
import { api } from '../api'
import { errorMessage } from '../errors'
import { evaluatePasswordStrength } from '../utils/password-strength'
import './ChangePasswordForm.css'

type ChangePasswordFormProps = {
  mode?: 'self-service' | 'forced'
  onSuccess?: () => void | Promise<void>
  show?: (message: string) => void
}

export function ChangePasswordForm({
  mode = 'self-service',
  onSuccess,
  show,
}: ChangePasswordFormProps) {
  const idPrefix = useId()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errorText, setErrorText] = useState('')
  const [successText, setSuccessText] = useState('')

  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword])
  const matchesConfirm = confirmPassword.length > 0 && newPassword === confirmPassword
  const differentFromCurrent =
    newPassword.length > 0 && currentPassword.length > 0 && newPassword !== currentPassword

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorText('')
    setSuccessText('')

    if (newPassword.trim().length === 0) {
      setErrorText('Kata sandi baru tidak boleh hanya berisi spasi.')
      return
    }
    if (newPassword.length < 12 || newPassword.length > 128) {
      setErrorText('Kata sandi baru harus terdiri dari 12 hingga 128 karakter.')
      return
    }
    if (newPassword === currentPassword) {
      setErrorText('Kata sandi baru harus berbeda dari kata sandi saat ini.')
      return
    }
    if (newPassword !== confirmPassword) {
      setErrorText('Konfirmasi kata sandi baru tidak cocok.')
      return
    }

    setBusy(true)
    try {
      await api<{ changed: boolean }>('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      const msg =
        mode === 'forced'
          ? 'Kata sandi baru tersimpan. Sesi login lain telah dicabut.'
          : 'Kata sandi berhasil diperbarui. Seluruh sesi login di perangkat lain telah dikeluarkan.'
      setSuccessText(msg)
      show?.(msg)
      await onSuccess?.()
    } catch (error) {
      const msg = errorMessage(error, 'Gagal memperbarui kata sandi. Periksa kembali input Anda.')
      setErrorText(msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="cpw-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
      <div className="cpw-head">
        <span className="eyebrow">KEAMANAN AKUN</span>
        <h3>{mode === 'forced' ? 'Buat kata sandi baru' : 'Ganti kata sandi'}</h3>
        <p className="cpw-subtitle">
          {mode === 'forced'
            ? 'Masukkan kata sandi sementara yang diberikan admin, lalu buat kata sandi baru minimal 12 karakter.'
            : 'Setelah diperbarui, sesi login pada perangkat lain akan otomatis dikeluarkan demi keamanan akun Anda.'}
        </p>
      </div>

      {errorText && (
        <div className="cpw-banner cpw-banner--error" role="alert">
          <ShieldAlert size={18} aria-hidden="true" />
          <span>{errorText}</span>
        </div>
      )}

      {successText && (
        <div className="cpw-banner cpw-banner--success" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{successText}</span>
        </div>
      )}

      <div className="cpw-field">
        <label htmlFor={`${idPrefix}-current`}>
          {mode === 'forced' ? 'Kata sandi sementara' : 'Kata sandi saat ini'}
        </label>
        <div className="cpw-input-wrap">
          <input
            id={`${idPrefix}-current`}
            name="currentPassword"
            type={showCurrent ? 'text' : 'password'}
            autoComplete="current-password"
            maxLength={128}
            required
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            disabled={busy}
          />
          <button
            type="button"
            className="cpw-toggle"
            aria-label={showCurrent ? 'Sembunyikan kata sandi saat ini' : 'Tampilkan kata sandi saat ini'}
            aria-pressed={showCurrent}
            onClick={() => setShowCurrent((prev) => !prev)}
          >
            {showCurrent ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div className="cpw-field">
        <label htmlFor={`${idPrefix}-new`}>Kata sandi baru</label>
        <div className="cpw-input-wrap">
          <input
            id={`${idPrefix}-new`}
            name="newPassword"
            type={showNew ? 'text' : 'password'}
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            disabled={busy}
          />
          <button
            type="button"
            className="cpw-toggle"
            aria-label={showNew ? 'Sembunyikan kata sandi baru' : 'Tampilkan kata sandi baru'}
            aria-pressed={showNew}
            onClick={() => setShowNew((prev) => !prev)}
          >
            {showNew ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>

        <div className="cpw-strength" aria-live="polite">
          <div className="cpw-strength-bars" aria-hidden="true">
            {[1, 2, 3, 4].map((step) => (
              <span
                key={step}
                className={`cpw-bar${strength.score >= step ? ` is-${strength.tone}` : ''}`}
              />
            ))}
          </div>
          <span className={`cpw-strength-label is-${strength.tone}`}>{strength.label}</span>
        </div>

        <ul className="cpw-checklist">
          <li className={strength.checks.length && strength.checks.notBlank ? 'is-ok' : ''}>
            <Check size={14} aria-hidden="true" /> 12 sampai 128 karakter (bukan spasi saja)
          </li>
          <li className={differentFromCurrent ? 'is-ok' : ''}>
            <Check size={14} aria-hidden="true" /> Berbeda dari kata sandi saat ini
          </li>
          <li className={strength.checks.hasUpperAndLower && strength.checks.hasNumber ? 'is-ok' : ''}>
            <Check size={14} aria-hidden="true" /> Disarankan kombinasi huruf besar, kecil, dan angka
          </li>
        </ul>
      </div>

      <div className="cpw-field">
        <label htmlFor={`${idPrefix}-confirm`}>Konfirmasi kata sandi baru</label>
        <div className="cpw-input-wrap">
          <input
            id={`${idPrefix}-confirm`}
            name="confirmPassword"
            type={showConfirm ? 'text' : 'password'}
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            disabled={busy}
          />
          <button
            type="button"
            className="cpw-toggle"
            aria-label={showConfirm ? 'Sembunyikan konfirmasi kata sandi' : 'Tampilkan konfirmasi kata sandi'}
            aria-pressed={showConfirm}
            onClick={() => setShowConfirm((prev) => !prev)}
          >
            {showConfirm ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
        {confirmPassword.length > 0 && !matchesConfirm && (
          <span className="cpw-hint-error">Konfirmasi kata sandi belum cocok.</span>
        )}
      </div>

      <button type="submit" className="button button-primary cpw-submit" disabled={busy}>
        <LockKeyhole size={16} aria-hidden="true" />
        <span>{busy ? 'Menyimpan kata sandi...' : 'Simpan kata sandi baru'}</span>
      </button>
    </form>
  )
}
