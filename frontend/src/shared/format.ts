export const formatThousand = (value: number) =>
  new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.max(0, Math.trunc(value)))

export const money = (value: number) => `Rp${formatThousand(value)}`

export function formatDurationMinutes(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes))
  if (rounded === 0) return '0 menit'
  if (rounded >= 60 && rounded % 60 === 0) return `${rounded / 60} jam`
  return `${rounded} menit`
}

export const formatDate = (value: string, options: Intl.DateTimeFormatOptions = {}) =>
  new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', ...options }).format(
    new Date(`${value}T12:00:00Z`),
  )

export function localTime(iso: string, timezone: string) {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(new Date(iso))
    .replace(':', '.')
}

export function localDateTime(iso: string, timezone: string) {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: timezone,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

export function levelName(level: string) {
  return level === 'beginner' ? 'Pemula' : level === 'intermediate_1' ? 'Lanjutan 1' : 'Lanjutan 2'
}

export const WALLET_ENTRY_KIND_LABEL: Record<string, string> = {
  class_refund: 'Pengembalian biaya kelas',
  late_payment: 'Kredit pembayaran terlambat',
  class_purchase: 'Pembelian kelas dengan saldo',
  reservation_release: 'Pelepasan saldo tertahan',
  correction: 'Penyesuaian saldo studio',
  payout_withdrawal: 'Penarikan dana saldo',
  payout_refund: 'Pengembalian penarikan ditolak',
}

export function walletEntryKindLabel(kind: string, amountIdr?: number): string {
  if (WALLET_ENTRY_KIND_LABEL[kind]) return WALLET_ENTRY_KIND_LABEL[kind]
  if (amountIdr !== undefined) return amountIdr >= 0 ? 'Saldo masuk' : 'Saldo digunakan'
  return 'Penyesuaian saldo'
}

export function statusName(status: string) {
  return (
    (
      {
        confirmed: 'Terkonfirmasi',
        pending_payment: 'Menunggu pembayaran',
        cancelled: 'Dibatalkan',
        expired: 'Kedaluwarsa',
      } as Record<string, string>
    )[status] ?? status
  )
}
