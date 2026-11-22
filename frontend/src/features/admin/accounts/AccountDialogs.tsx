import type { FormEvent } from 'react'
import { Check, Plus } from 'lucide-react'
import type { AdminAccount } from '../../../shared/api'
import { AdminDialog } from '../AdminDialog'
import {
  ALL_STAFF_PERMISSIONS,
  STAFF_PERMISSION_PRESETS,
  type PermissionPresetKey,
} from './staff-permissions-config'
import type { StaffDraft } from './useAdminAccounts'

type Props = {
  superadmin: boolean
  busy: boolean
  staffOpen: boolean
  staff: StaffDraft
  setStaff: (next: StaffDraft) => void
  onCloseStaff: () => void
  onCreateStaff: (event: FormEvent<HTMLFormElement>) => void
  resetTarget: AdminAccount | null
  verificationNote: string
  setVerificationNote: (note: string) => void
  onCloseReset: () => void
  onResetPassword: (event: FormEvent<HTMLFormElement>) => void
  credential: { email: string; password: string } | null
  onCloseCredential: () => void
  editTarget: AdminAccount | null
  editProfile: { fullName: string; email: string }
  setEditProfile: (next: { fullName: string; email: string }) => void
  onCloseEdit: () => void
  onSaveEdit: (event: FormEvent<HTMLFormElement>) => void
}

export function AccountDialogs({
  superadmin,
  busy,
  staffOpen,
  staff,
  setStaff,
  onCloseStaff,
  onCreateStaff,
  resetTarget,
  verificationNote,
  setVerificationNote,
  onCloseReset,
  onResetPassword,
  credential,
  onCloseCredential,
  editTarget,
  editProfile,
  setEditProfile,
  onCloseEdit,
  onSaveEdit,
}: Props) {
  return (
    <>
      {credential && (
        <AdminDialog
          open
          title="Kata sandi sementara"
          description={`Untuk ${credential.email}. Sampaikan langsung kepada pemilik akun; kata sandi tidak dapat ditampilkan lagi setelah ditutup.`}
          onClose={onCloseCredential}
        >
          <div className="admin-secret" role="status">
            <strong>Kata sandi sementara untuk {credential.email}</strong>
            <code>{credential.password}</code>
            <p>
              Tampilkan sekali kepada pemilik akun. Salin atau sampaikan sekarang; setelah ditutup tidak dapat dilihat
              lagi. Pengguna wajib menggantinya saat masuk.
            </p>
            <button className="button button-outline" onClick={onCloseCredential}>
              Sudah disampaikan · tutup
            </button>
          </div>
        </AdminDialog>
      )}

      <AdminDialog
        open={staffOpen}
        title="Buat akun staf"
        description="Sandi sementara dibuat acak dan hanya muncul setelah akun berhasil dibuat. Staf operasional maupun keuangan memakai peran Staf Admin dengan hak akses modul dinamis."
        onClose={onCloseStaff}
        wide={superadmin && staff.role === 'admin'}
      >
        <form className="live-form admin-dialog-form" onSubmit={onCreateStaff}>
          <label>
            Nama lengkap
            <input
              required
              minLength={2}
              maxLength={100}
              value={staff.fullName}
              onChange={(event) => setStaff({ ...staff, fullName: event.target.value })}
            />
          </label>
          <label>
            Email
            <input
              required
              type="email"
              value={staff.email}
              onChange={(event) => setStaff({ ...staff, email: event.target.value })}
            />
          </label>
          <label>
            Peran
            <select
              value={staff.role}
              onChange={(event) =>
                setStaff({ ...staff, role: event.target.value as StaffDraft['role'] })
              }
            >
              <option value="coach">Pelatih</option>
              {superadmin && <option value="admin">Staf Admin</option>}
              {superadmin && <option value="superadmin">Superadmin</option>}
            </select>
          </label>
          {superadmin && staff.role === 'admin' && (
            <div style={{ display: 'grid', gap: '10px', marginTop: '4px' }}>
              <div className="preset-bar">
                <span className="preset-label">Preset Divisi Staf:</span>
                {(Object.keys(STAFF_PERMISSION_PRESETS) as PermissionPresetKey[]).map((presetKey) => {
                  const preset = STAFF_PERMISSION_PRESETS[presetKey]
                  const active =
                    staff.permissions.length === preset.keys.length &&
                    preset.keys.every((k) => staff.permissions.includes(k))
                  return (
                    <button
                      key={presetKey}
                      type="button"
                      className={`chip-button ${active ? 'chip-primary' : ''}`}
                      onClick={() => setStaff({ ...staff, permissions: [...preset.keys] })}
                    >
                      {preset.label}
                    </button>
                  )
                })}
              </div>
              <div className="permissions-grid" style={{ marginBottom: '4px' }}>
                {ALL_STAFF_PERMISSIONS.map((perm) => {
                  const checked = staff.permissions.includes(perm.key)
                  return (
                    <label key={perm.key} className={`permission-toggle-item${checked ? ' is-active' : ''}`}>
                      <input
                        className="permission-checkbox"
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setStaff({
                            ...staff,
                            permissions: checked
                              ? staff.permissions.filter((k) => k !== perm.key)
                              : [...staff.permissions, perm.key],
                          })
                        }
                      />
                      <div className="perm-info">
                        <strong>{perm.label}</strong>
                        <small>{perm.desc}</small>
                      </div>
                    </label>
                  )
                })}
              </div>
            </div>
          )}
          <button className="button button-create" disabled={busy}>
            <Plus size={15} /> Buat Staf
          </button>
        </form>
      </AdminDialog>

      <AdminDialog
        open={Boolean(resetTarget)}
        title={`Reset sandi${resetTarget ? ` · ${resetTarget.fullName}` : ''}`}
        description={
          resetTarget
            ? resetTarget.role === 'customer'
              ? 'Pastikan pelanggan menunjukkan akses ke inbox email akun di hadapan admin. Jangan simpan salinan identitas.'
              : 'Kenali pelatih atau admin sebagai staf sebelum reset. Jangan simpan salinan identitas.'
            : undefined
        }
        onClose={onCloseReset}
      >
        {resetTarget && (
          <form className="live-form admin-dialog-form" onSubmit={onResetPassword}>
            <label>
              Catatan verifikasi
              <input
                required
                minLength={8}
                maxLength={500}
                value={verificationNote}
                onChange={(event) => setVerificationNote(event.target.value)}
                placeholder="Cara identitas diverifikasi langsung"
              />
            </label>
            <div className="admin-form-actions">
              <button className="button button-danger" disabled={busy}>
                Reset dan Cabut Sesi
              </button>
              <button className="button button-text" type="button" onClick={onCloseReset}>
                Batal
              </button>
            </div>
          </form>
        )}
      </AdminDialog>

      <AdminDialog
        open={Boolean(editTarget)}
        title={`Ubah Profil Akun${editTarget ? ` · ${editTarget.fullName}` : ''}`}
        description="Perbarui nama lengkap atau alamat email login pengguna. Riwayat transaksi, jadwal, dan log audit tetap terhubung ke akun ini."
        onClose={onCloseEdit}
      >
        {editTarget && (
          <form className="live-form admin-dialog-form" onSubmit={onSaveEdit}>
            <label>
              Nama lengkap
              <input
                required
                minLength={2}
                maxLength={100}
                value={editProfile.fullName}
                onChange={(event) => setEditProfile({ ...editProfile, fullName: event.target.value })}
              />
            </label>
            <label>
              Alamat email
              <input
                required
                type="email"
                value={editProfile.email}
                onChange={(event) => setEditProfile({ ...editProfile, email: event.target.value })}
              />
            </label>
            <div className="admin-form-actions">
              <button className="button button-create" disabled={busy}>
                <Check size={15} /> Simpan Perubahan
              </button>
              <button className="button button-text" type="button" onClick={onCloseEdit}>
                Batal
              </button>
            </div>
          </form>
        )}
      </AdminDialog>
    </>
  )
}
