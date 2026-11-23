import { Pencil, Plus, RotateCcw, ShieldCheck, UserCheck, UserX } from 'lucide-react'
import type { Actor } from '../../shared/api'
import type { PanelProps } from './management-common'
import { StaffPermissionsDialog } from './StaffPermissionsDialog'
import { AccountDialogs } from './accounts/AccountDialogs'
import { AccountRoleBadges } from './accounts/AccountRoleBadges'
import { ALL_STAFF_PERMISSIONS } from './accounts/staff-permissions-config'
import { useAdminAccounts } from './accounts/useAdminAccounts'

export function AdminAccountsPanel({ show, actor }: PanelProps & { actor?: Actor }) {
  const superadmin = actor?.role === 'superadmin'
  const state = useAdminAccounts(show)

  return (
    <section className="admin-workspace">
      <div className="admin-workspace-head" style={{ justifyContent: 'flex-end', marginBottom: '10px' }}>
        <button className="button button-create" onClick={() => state.setStaffOpen(true)}>
          <Plus size={15} /> Buat Akun Staf
        </button>
      </div>

      <div className="panel admin-account-search">
        <form className="admin-account-filters" onSubmit={state.submitSearch}>
          <label>
            Nama atau email
            <input
              value={state.search}
              onChange={(event) => state.setSearch(event.target.value)}
              placeholder="Cari nama atau email"
            />
          </label>
          <label>
            Peran
            <select
              value={state.role}
              onChange={(event) => {
                const nextRole = event.target.value
                state.setRole(nextRole)
                if (nextRole && nextRole !== 'admin') state.setPermission('')
                state.setPage(1)
              }}
            >
              <option value="">Semua peran</option>
              <option value="superadmin">Superadmin</option>
              <option value="admin">Staf Admin</option>
              <option value="coach">Pelatih</option>
              <option value="customer">Pelanggan</option>
            </select>
          </label>
          <label>
            Hak akses staf
            <select
              value={state.permission}
              disabled={Boolean(state.role && state.role !== 'admin')}
              onChange={(event) => {
                state.setPermission(event.target.value)
                state.setPage(1)
              }}
            >
              <option value="">Semua hak akses</option>
              {ALL_STAFF_PERMISSIONS.map((perm) => (
                <option key={perm.key} value={perm.key}>
                  {perm.label}
                </option>
              ))}
            </select>
          </label>
          <button className="button button-outline">Cari akun</button>
        </form>
        <span className="admin-results-count">{state.rows.length} akun di halaman ini</span>
      </div>

      <div className="panel admin-account-table-wrap">
        <div className="admin-table-scroll">
        <table className="admin-account-table">
          <thead>
            <tr>
              <th>Akun</th>
              <th>Peran</th>
              <th>Status Akses</th>
              <th className="admin-account-action-head">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {state.rows.map((row) => {
              const isAnonymized = Boolean(row.anonymizedAt)
              const isDisabled = Boolean(row.disabledAt)
              const canEditProfile = superadmin && !isAnonymized
              const canEditPerms = superadmin && row.role === 'admin' && !isDisabled && !isAnonymized
              const canReset =
                actor?.id !== row.id &&
                !isDisabled &&
                !isAnonymized &&
                (superadmin || ['coach', 'customer'].includes(row.role))
              const canToggleStatus = superadmin && actor?.id !== row.id && !isAnonymized
              return (
                <tr key={row.id}>
                  <td>
                    <strong>{row.fullName}</strong>
                    <small>{row.email}</small>
                  </td>
                  <td><AccountRoleBadges row={row} /></td>
                  <td>
                    {isAnonymized ? (
                      <span className="tag tag-red">Dianonimkan</span>
                    ) : isDisabled ? (
                      <span className="tag tag-red">Nonaktif</span>
                    ) : row.passwordChangeRequired ? (
                      <span className="tag tag-gold">Perlu ganti sandi</span>
                    ) : (
                      <span className="tag tag-green">Aktif</span>
                    )}
                  </td>
                  <td className="admin-account-action-cell">
                    <div className="admin-account-actions">
                      {canEditProfile || canEditPerms || canReset || canToggleStatus ? (
                        <>
                          {canEditProfile && (
                            <button
                              type="button"
                              className="button button-outline"
                              onClick={() => state.openEditProfile(row)}
                            >
                              <Pencil size={14} /> Ubah
                            </button>
                          )}
                          {canEditPerms && (
                            <button
                              className="button button-outline admin-account-perm-btn"
                              onClick={() => state.setPermissionsTarget(row)}
                            >
                              <ShieldCheck size={14} /> Atur Izin
                            </button>
                          )}
                          {canReset && (
                            <button
                              className="button button-outline admin-account-reset-btn"
                              onClick={() => {
                                state.setResetTarget(row)
                                state.setVerificationNote('')
                                state.setCredential(null)
                              }}
                            >
                              <RotateCcw size={14} /> Reset Sandi
                            </button>
                          )}
                          {canToggleStatus && (
                            <button
                              className="button button-outline"
                              disabled={state.busy}
                              onClick={() => void state.toggleAccountStatus(row)}
                            >
                              {isDisabled ? (
                                <><UserCheck size={14} /> Aktifkan</>
                              ) : (
                                <><UserX size={14} /> Nonaktifkan</>
                              )}
                            </button>
                          )}
                        </>
                      ) : (
                        <span className="admin-account-no-action">Tidak Ada Aksi</span>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        </div>
        {!state.rows.length && <div className="admin-empty-state">Tidak ada akun pada pencarian ini.</div>}
        <div className="admin-pagination">
          <button className="button button-outline" disabled={state.page === 1} onClick={() => state.setPage(state.page - 1)}>
            Sebelumnya
          </button>
          <span>Halaman {state.page}</span>
          <button className="button button-outline" disabled={state.rows.length < 20} onClick={() => state.setPage(state.page + 1)}>
            Berikutnya
          </button>
        </div>
      </div>

      <AccountDialogs
        superadmin={superadmin}
        busy={state.busy}
        staffOpen={state.staffOpen}
        staff={state.staff}
        setStaff={state.setStaff}
        onCloseStaff={() => state.setStaffOpen(false)}
        onCreateStaff={(event) => void state.createStaff(event)}
        resetTarget={state.resetTarget}
        verificationNote={state.verificationNote}
        setVerificationNote={state.setVerificationNote}
        onCloseReset={() => { state.setResetTarget(null); state.setVerificationNote('') }}
        onResetPassword={(event) => void state.resetPassword(event)}
        credential={state.credential}
        onCloseCredential={() => state.setCredential(null)}
        editTarget={state.editTarget}
        editProfile={state.editProfile}
        setEditProfile={state.setEditProfile}
        onCloseEdit={() => state.setEditTarget(null)}
        onSaveEdit={(event) => void state.saveAccountProfile(event)}
      />

      {state.permissionsTarget && (
        <StaffPermissionsDialog
          account={state.permissionsTarget}
          onClose={() => state.setPermissionsTarget(null)}
          onSaved={() => void state.load()}
          show={show}
        />
      )}
    </section>
  )
}
