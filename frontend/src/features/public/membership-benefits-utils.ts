import type { SiteItem } from '../../shared/api'

export const DEFAULT_SINGLE_TITLE = 'Kelas Satuan'
export const DEFAULT_SINGLE_DESC =
  'Pesan kelas pemula sesuai jadwal dengan pembayaran fleksibel per kehadiran.'
export const DEFAULT_MEMBER_TITLE = 'Membership Studio'

export function defaultSingleBenefits(guestDays: number): SiteItem[] {
  return [
    {
      title: 'Akses Kelas Pemula',
      body: 'Ikuti sesi tingkat pemula sesuai jadwal studio yang tersedia.',
      caption: 'single',
      mediaId: null,
    },
    {
      title: `Visibilitas Jadwal ${guestDays} Hari`,
      body: `Lihat dan pesan kelas tersedia hingga ${guestDays} hari ke depan.`,
      caption: 'single',
      mediaId: null,
    },
    {
      title: 'Tanpa Komitmen Bulanan',
      body: 'Bayar langsung setiap kali sesi dipilih tanpa ikatan paket aktif.',
      caption: 'single',
      mediaId: null,
    },
  ]
}

export function splitMembershipFeatureItems(items: SiteItem[]) {
  const singleHeader = items.find((item) => item.caption === 'single_header') ?? null
  const memberHeader = items.find((item) => item.caption === 'member_header') ?? null
  const singleItems = items.filter((item) => item.caption === 'single' && item.title.trim())
  const memberItems = items.filter(
    (item) => (!item.caption || item.caption === 'member') && item.title.trim(),
  )
  return { singleHeader, memberHeader, singleItems, memberItems }
}
