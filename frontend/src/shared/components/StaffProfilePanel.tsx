import { useEffect, useState, type FormEvent } from 'react'
import { Check, ShieldCheck } from 'lucide-react'
import { api, type Actor } from '../api'
import { errorMessage } from '../errors'
import { AvatarUpload } from '../../features/customer/AvatarUpload'
import { ChangePasswordForm } from './ChangePasswordForm'
import './StaffProfilePanel.css'

const ROLE_LABELS: Record<Actor['role'], string> = {
  superadmin: 'Superadmin Studio',
  admin: 'Staf Admin',
  finance: 'Staf Keuangan',
  coach: 'Pelatih Studio',
  customer: 'Pelanggan',
}

const PERMISSION_LABELS: Record<string, string> = {
  front_desk: 'Verifikasi Tiket',
  lockers: 'Loker Fisik',
  classes_schedule: 'Kelas & Jadwal',
  community_events: 'Event Komunitas',
  studio_content: 'Konten Publik',
  studio_policy: 'Aturan Studio',
  finance_reports: 'Laporan Keuangan',
  finance_payouts: 'Pencairan Dompet',
  staff_management: 'Manajemen Akun',
}

type StaffProfilePanelProps = {
  actor: Actor
  onNameChanged: (name: string) => void
  onAvatarChanged: (url: string | null) => void
  show: (message: string) => void
}

export function StaffProfilePanel({
  actor,
  onNameChanged,
  onAvatarChanged,
  show,
}: StaffProfilePanelProps) {
  const [name, setName] = useState(actor.fullName)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setName(actor.fullName)
  }, [actor.fullName])

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = name.trim()
    if (trimmed.length < 2 || trimmed.length > 100) {
      show('Nama lengkap harus terdiri dari 2 sampai 100 karakter.')
      return
    }
    setBusy(true)
    try {
      const result = await api<{ fullName: string }>('/me', {
        method: 'PATCH',
        body: { fullName: trimmed },
      })
      setName(result.fullName)
      onNameChanged(result.fullName)
      show('Nama profil berhasil diperbarui.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const permissions = actor.permissions ?? []

  return (
    <section className="staff-profile-layout">
      <div className="panel staff-profile-card">
        <AvatarUpload
          currentAvatarUrl={actor.avatarUrl}
          fullName={actor.fullName}
          hint="Format JPG, PNG, atau WebP, maks. 2 MB."
          onAvatarChanged={onAvatarChanged}
          show={show}
        />

        <form className="staff-profile-form" onSubmit={(event) => void saveName(event)}>
          <div className="staff-profile-role">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>{ROLE_LABELS[actor.role]}</span>
          </div>

          <label className="staff-profile-field">
            <span>Nama lengkap</span>
            <input
              value={name}
              minLength={2}
              maxLength={100}
              required
              onChange={(event) => setName(event.target.value)}
              disabled={busy}
            />
          </label>

          <label className="staff-profile-field">
            <span>Email akun</span>
            <input value={actor.email} readOnly aria-readonly="true" />
          </label>

          {actor.role === 'admin' && (
            <div className="staff-profile-perms">
              <span className="staff-profile-perms-label">Hak akses aktif</span>
              {permissions.length > 0 ? (
                <div className="staff-profile-perm-tags">
                  {permissions.map((perm) => (
                    <span className="staff-profile-perm-tag" key={perm}>
                      {PERMISSION_LABELS[perm] ?? perm}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="staff-profile-perm-empty">Belum ada hak akses modul yang ditetapkan.</p>
              )}
            </div>
          )}

          <button type="submit" className="button button-outline staff-profile-save" disabled={busy}>
            <Check size={16} aria-hidden="true" />
            <span>{busy ? 'Menyimpan...' : 'Simpan nama profil'}</span>
          </button>
        </form>
      </div>

      <div className="panel staff-profile-card">
        <ChangePasswordForm mode="self-service" show={show} />
      </div>
    </section>
  )
}
