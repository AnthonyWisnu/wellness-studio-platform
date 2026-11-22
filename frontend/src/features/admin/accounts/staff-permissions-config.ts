export type StaffPermissionItem = {
  key: string
  label: string
  shortLabel: string
  badgeTone: string
  desc: string
}

export type PermissionPresetKey = 'reception' | 'schedule' | 'finance' | 'manager'

export const ALL_STAFF_PERMISSIONS: readonly StaffPermissionItem[] = [
  {
    key: 'front_desk',
    label: 'Verifikasi Tiket Lobi',
    shortLabel: 'Meja Depan',
    badgeTone: 'seg-green',
    desc: 'Memvalidasi e-ticket QR kedatangan peserta di meja depan',
  },
  {
    key: 'lockers',
    label: 'Matriks Loker Fisik',
    shortLabel: 'Loker',
    badgeTone: 'seg-teal',
    desc: 'Melihat status dan menetapkan loker fisik member studio',
  },
  {
    key: 'classes_schedule',
    label: 'Kelola Kelas & Jadwal',
    shortLabel: 'Jadwal Kelas',
    badgeTone: 'seg-amber',
    desc: 'Mengatur sesi kelas, kategori kelas, jadwal rutin, dan paket',
  },
  {
    key: 'community_events',
    label: 'Event Komunitas',
    shortLabel: 'Event Komunitas',
    badgeTone: 'seg-violet',
    desc: 'Mengelola jadwal event luar studio, brosur, dan pendaftar',
  },
  {
    key: 'studio_content',
    label: 'Konten Situs Publik',
    shortLabel: 'CMS Publik',
    badgeTone: 'seg-ink',
    desc: 'Mengubah teks, galeri foto, dan tata letak landing page',
  },
  {
    key: 'studio_policy',
    label: 'Aturan Kebijakan Studio',
    shortLabel: 'Kebijakan',
    badgeTone: 'seg-ink',
    desc: 'Mengatur batas pembatalan, kuota, dan durasi hold kursi',
  },
  {
    key: 'finance_reports',
    label: 'Laporan Keuangan',
    shortLabel: 'Keuangan',
    badgeTone: 'seg-blue',
    desc: 'Melihat omzet riil, mutasi saldo, dan ekspor rekonsiliasi CSV',
  },
  {
    key: 'finance_payouts',
    label: 'Persetujuan Payout',
    shortLabel: 'Payout',
    badgeTone: 'seg-blue',
    desc: 'Memverifikasi dan memproses transfer penarikan dana member',
  },
  {
    key: 'staff_management',
    label: 'Manajemen Akun Staf',
    shortLabel: 'Kelola Staf',
    badgeTone: 'seg-amber',
    desc: 'Mendaftarkan staf baru dan mereset kata sandi sementara',
  },
]

export const STAFF_PERMISSION_PRESETS: Record<
  PermissionPresetKey,
  { label: string; keys: string[] }
> = {
  reception: { label: 'Resepsionis Lobi', keys: ['front_desk', 'lockers'] },
  schedule: { label: 'Koordinator Kelas', keys: ['classes_schedule', 'community_events'] },
  finance: { label: 'Staf Keuangan', keys: ['finance_reports', 'finance_payouts'] },
  manager: { label: 'Manajer Umum', keys: ALL_STAFF_PERMISSIONS.map((p) => p.key) },
}
