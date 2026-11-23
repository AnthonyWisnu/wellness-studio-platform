import type { Actor } from '../../shared/api'

export type DashboardRole = Actor['role']
export type DashboardItem = { id: string; label: string }
export type DashboardGroup = { label: string; items: DashboardItem[] }

export function getDashboardNavigation(actor: Actor): DashboardGroup[] {
  if (actor.role === 'superadmin') {
    return [
      { label: 'Menu Utama', items: [{ id: 'sessions', label: 'Ringkasan' }] },
      {
        label: 'Kelas & Jadwal',
        items: [
          { id: 'manage', label: 'Kelola Sesi' },
          { id: 'classes', label: 'Jenis Kelas' },
          { id: 'rules', label: 'Jadwal Berulang' },
          { id: 'attendance', label: 'Verifikasi Tiket' },
        ],
      },
      {
        label: 'Operasional',
        items: [
          { id: 'events', label: 'Event Komunitas' },
          { id: 'accounts', label: 'Manajemen Akun' },
          { id: 'packages', label: 'Paket Member' },
          { id: 'lockers', label: 'Loker Fisik' },
          { id: 'finance', label: 'Laporan Keuangan' },
        ],
      },
      {
        label: 'Sistem & Integrasi',
        items: [
          { id: 'policy', label: 'Aturan Studio' },
          { id: 'legal', label: 'Hukum & Privasi' },
          { id: 'content', label: 'Konten Publik' },
          { id: 'payment', label: 'Gerbang Midtrans' },
        ],
      },
      {
        label: 'Akun Saya',
        items: [{ id: 'profile', label: 'Profil & Keamanan' }],
      },
    ]
  }

  if (actor.role === 'admin' || actor.role === 'finance') {
    const perms = actor.permissions ?? []
    const activePerms =
      actor.role === 'finance' && perms.length === 0
        ? ['finance_reports', 'finance_payouts']
        : perms

    const groups: DashboardGroup[] = [
      { label: 'Menu Utama', items: [{ id: 'sessions', label: 'Ringkasan' }] },
    ]

    const frontDeskItems: DashboardItem[] = []
    if (activePerms.includes('front_desk')) frontDeskItems.push({ id: 'attendance', label: 'Verifikasi Tiket' })
    if (activePerms.includes('lockers')) frontDeskItems.push({ id: 'lockers', label: 'Loker Fisik' })
    if (frontDeskItems.length > 0) groups.push({ label: 'Meja Depan', items: frontDeskItems })

    const classItems: DashboardItem[] = []
    if (activePerms.includes('classes_schedule')) {
      classItems.push(
        { id: 'manage', label: 'Kelola Sesi' },
        { id: 'classes', label: 'Jenis Kelas' },
        { id: 'rules', label: 'Jadwal Berulang' },
        { id: 'packages', label: 'Paket Member' },
      )
    }
    if (classItems.length > 0) groups.push({ label: 'Kelas & Sesi', items: classItems })

    const opItems: DashboardItem[] = []
    if (activePerms.includes('community_events')) opItems.push({ id: 'events', label: 'Event Komunitas' })
    if (activePerms.includes('staff_management')) opItems.push({ id: 'accounts', label: 'Manajemen Akun' })
    if (activePerms.includes('finance_reports') || activePerms.includes('finance_payouts')) {
      opItems.push({ id: 'finance', label: 'Laporan Keuangan' })
    }
    if (opItems.length > 0) groups.push({ label: 'Operasional', items: opItems })

    const systemItems: DashboardItem[] = []
    if (activePerms.includes('studio_policy')) systemItems.push({ id: 'policy', label: 'Aturan Studio' })
    if (activePerms.includes('studio_content')) systemItems.push({ id: 'content', label: 'Konten Publik' })
    if (systemItems.length > 0) groups.push({ label: 'Pengaturan Studio', items: systemItems })

    groups.push({ label: 'Akun Saya', items: [{ id: 'profile', label: 'Profil & Keamanan' }] })
    return groups
  }

  if (actor.role === 'coach') {
    return [
      {
        label: 'Ruang Pelatih',
        items: [
          { id: 'overview', label: 'Ringkasan' },
          { id: 'attendance', label: 'Peserta & Absensi' },
          { id: 'events', label: 'Event Komunitas' },
        ],
      },
      {
        label: 'Akun Saya',
        items: [{ id: 'profile', label: 'Profil & Keamanan' }],
      },
    ]
  }

  return [
    {
      label: 'Akun Saya',
      items: [
        { id: 'overview', label: 'Ringkasan' },
        { id: 'bookings', label: 'Booking Saya' },
        { id: 'membership', label: 'Paket & Pembayaran' },
        { id: 'wallet', label: 'Saldo & Loker' },
        { id: 'profile', label: 'Profil & Kesehatan' },
      ],
    },
  ]
}

export const dashboardNavigation: Record<DashboardRole, DashboardGroup[]> = {
  superadmin: getDashboardNavigation({
    id: '',
    email: '',
    fullName: '',
    role: 'superadmin',
    passwordChangeRequired: false,
  }),
  finance: getDashboardNavigation({
    id: '',
    email: '',
    fullName: '',
    role: 'finance',
    permissions: ['finance_reports', 'finance_payouts'],
    passwordChangeRequired: false,
  }),
  admin: getDashboardNavigation({
    id: '',
    email: '',
    fullName: '',
    role: 'admin',
    permissions: ['front_desk', 'lockers', 'classes_schedule', 'community_events'],
    passwordChangeRequired: false,
  }),
  coach: getDashboardNavigation({
    id: '',
    email: '',
    fullName: '',
    role: 'coach',
    passwordChangeRequired: false,
  }),
  customer: getDashboardNavigation({
    id: '',
    email: '',
    fullName: '',
    role: 'customer',
    passwordChangeRequired: false,
  }),
}

export function resolveDashboardSection(actorOrRole: Actor | DashboardRole, path: string) {
  const requested = path.split('/')[2]
  const groups = typeof actorOrRole === 'string'
    ? dashboardNavigation[actorOrRole]
    : getDashboardNavigation(actorOrRole)
  const items = groups.flatMap((group) => group.items)
  return items.find((item) => item.id === requested)?.id ?? items[0]?.id ?? 'sessions'
}

export function dashboardTitle(actorOrRole: Actor | DashboardRole, section: string) {
  const groups = typeof actorOrRole === 'string'
    ? dashboardNavigation[actorOrRole]
    : getDashboardNavigation(actorOrRole)
  return groups.flatMap((group) => group.items).find((item) => item.id === section)?.label ?? 'Ringkasan'
}
