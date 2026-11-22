import { useEffect, useState } from 'react'
import { api } from '../../shared/api'
import type { AdminAccount } from '../../shared/types/auth'
import { AdminDialog } from './AdminDialog'
import {
  ALL_STAFF_PERMISSIONS,
  STAFF_PERMISSION_PRESETS,
  type PermissionPresetKey,
} from './accounts/staff-permissions-config'

type Props = {
  account: AdminAccount | null
  onClose: () => void
  onSaved: () => void
  show: (message: string) => void
}

export function StaffPermissionsDialog({ account, onClose, onSaved, show }: Props) {
  const [selected, setSelected] = useState<string[]>(account?.permissions ?? [])
  const [activePreset, setActivePreset] = useState<PermissionPresetKey | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const perms = account?.permissions ?? []
    setSelected(perms)
    if (perms.length === ALL_STAFF_PERMISSIONS.length && ALL_STAFF_PERMISSIONS.every((p) => perms.includes(p.key))) {
      setActivePreset('manager')
    } else {
      setActivePreset(null)
    }
  }, [account?.id, account?.permissions])

  if (!account) return null

  function toggle(key: string) {
    setActivePreset(null)
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    )
  }

  function applyPreset(preset: PermissionPresetKey) {
    setActivePreset(preset)
    setSelected([...STAFF_PERMISSION_PRESETS[preset].keys])
  }

  function isPresetActive(preset: PermissionPresetKey): boolean {
    if (activePreset === preset) return true
    const target = STAFF_PERMISSION_PRESETS[preset].keys
    return selected.length === target.length && target.every((k) => selected.includes(k))
  }

  async function handleSave() {
    setSaving(true)
    try {
      await api(`/admin/staff/${account!.id}/permissions`, {
        method: 'PATCH',
        body: { permissions: selected },
      })
      show('Hak akses staf berhasil diperbarui.')
      onSaved()
      onClose()
    } catch (err) {
      show(err instanceof Error ? err.message : 'Gagal menyimpan hak akses staf.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminDialog
      open={Boolean(account)}
      title={`Hak Akses: ${account.fullName}`}
      description={`${account.email} · Peran ${account.role.toUpperCase()}`}
      onClose={onClose}
      wide
    >
      <div className="preset-bar">
        <span className="preset-label">Preset Cepat:</span>
        <button
          type="button"
          className={`chip-button ${isPresetActive('reception') ? 'chip-primary' : ''}`}
          onClick={() => applyPreset('reception')}
        >
          Resepsionis Lobi
        </button>
        <button
          type="button"
          className={`chip-button ${isPresetActive('schedule') ? 'chip-primary' : ''}`}
          onClick={() => applyPreset('schedule')}
        >
          Koordinator Kelas
        </button>
        <button
          type="button"
          className={`chip-button ${isPresetActive('finance') ? 'chip-primary' : ''}`}
          onClick={() => applyPreset('finance')}
        >
          Staf Keuangan
        </button>
        <button
          type="button"
          className={`chip-button ${isPresetActive('manager') ? 'chip-primary' : ''}`}
          onClick={() => applyPreset('manager')}
        >
          Manajer Umum
        </button>
      </div>

      <div className="permissions-grid">
        {ALL_STAFF_PERMISSIONS.map((p) => {
          const active = selected.includes(p.key)
          return (
            <label
              key={p.key}
              className={`permission-toggle-item${active ? ' is-active' : ''}`}
            >
              <input
                className="permission-checkbox"
                type="checkbox"
                checked={active}
                onChange={() => toggle(p.key)}
              />
              <div className="perm-info">
                <strong>{p.label}</strong>
                <small>{p.desc}</small>
              </div>
            </label>
          )
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e7e3da', paddingTop: '16px' }}>
        <button type="button" className="button button-outline" onClick={onClose} disabled={saving}>
          Batal
        </button>
        <button type="button" className="button button-primary" onClick={handleSave} disabled={saving}>
          {saving ? 'Menyimpan...' : 'Simpan Hak Akses'}
        </button>
      </div>
    </AdminDialog>
  )
}
