import type { AdminAccount } from '../../../shared/api'
import { ALL_STAFF_PERMISSIONS } from './staff-permissions-config'

function roleMeta(role: string) {
  if (role === 'superadmin') return { tone: 'seg-ink', label: 'Superadmin' }
  if (role === 'customer') return { tone: 'seg-teal', label: 'Pelanggan' }
  if (role === 'coach') return { tone: 'seg-green', label: 'Pelatih' }
  return { tone: 'seg-amber', label: 'Staf Admin' }
}

export function AccountRoleBadges({ row }: { row: AdminAccount }) {
  const badge = roleMeta(row.role)
  const activePerms = row.permissions ?? []
  return (
    <div className="saas-split-badge" style={{ flexWrap: 'wrap', maxWidth: '100%' }}>
      <span className={`saas-split-segment ${badge.tone}`}>{badge.label}</span>
      {row.role === 'admin' &&
        ALL_STAFF_PERMISSIONS.filter((p) => activePerms.includes(p.key)).map((perm) => (
          <span key={perm.key} className={`saas-split-segment ${perm.badgeTone}`}>
            {perm.shortLabel}
          </span>
        ))}
    </div>
  )
}
