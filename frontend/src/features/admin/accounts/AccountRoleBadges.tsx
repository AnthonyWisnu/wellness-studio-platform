import type { AdminAccount } from '../../../shared/api'

function roleMeta(role: string) {
  if (role === 'superadmin') return { tone: 'seg-ink', label: 'Superadmin' }
  if (role === 'customer') return { tone: 'seg-teal', label: 'Pelanggan' }
  if (role === 'coach') return { tone: 'seg-green', label: 'Pelatih' }
  return { tone: 'seg-amber', label: 'Staf Admin' }
}

export function AccountRoleBadges({ row }: { row: AdminAccount }) {
  const badge = roleMeta(row.role)
  return (
    <div className="saas-split-badge">
      <span className={`saas-split-segment ${badge.tone}`}>{badge.label}</span>
      {row.role === 'admin' && row.permissions?.includes('finance_reports') && (
        <span className="saas-split-segment seg-blue">Keuangan</span>
      )}
      {row.role === 'admin' && row.permissions?.includes('front_desk') && (
        <span className="saas-split-segment seg-green">Meja Depan</span>
      )}
      {row.role === 'admin' && row.permissions?.includes('classes_schedule') && (
        <span className="saas-split-segment seg-amber">Jadwal Kelas</span>
      )}
      {row.role === 'admin' && row.permissions?.includes('community_events') && (
        <span className="saas-split-segment seg-violet">Event Komunitas</span>
      )}
    </div>
  )
}
