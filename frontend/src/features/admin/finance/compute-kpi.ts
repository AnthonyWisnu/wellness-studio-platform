import type { AdminBookingRecord, AdminPaymentRecord, AdminWalletRecord } from '../../../shared/api'
import { money } from '../../../shared/format'
import type { Listing, Tab } from '../finance-types'

export type FinanceKpi = {
  metric1Label: string
  metric1Val: string
  metric1Desc: string
  metric2Label: string
  metric2Val: string
  metric2Desc: string
  metric3Label: string
  metric3Val: string
  metric3Desc: string
}

export function computeFinanceKpi(tab: Tab, data: Listing | null): FinanceKpi {
  if (tab === 'withdrawals') {
    return {
      metric1Label: 'PENARIKAN SALDO',
      metric1Val: 'Payout Dompet',
      metric1Desc: 'Pencairan saldo rekening & e-wallet',
      metric2Label: 'VERIFIKASI TRANSFER',
      metric2Val: 'Manual Keuangan',
      metric2Desc: 'Verifikasi bukti transfer oleh staf keuangan',
      metric3Label: 'METODE DIDUKUNG',
      metric3Val: 'Bank & E-Wallet',
      metric3Desc: 'BCA, Mandiri, BRI, GoPay, DANA',
    }
  }
  if (!data || !data.items.length) {
    return {
      metric1Label: 'TOTAL DATA',
      metric1Val: data ? String(data.total) : '0',
      metric1Desc: 'Total catatan tercatat',
      metric2Label: 'STATUS AKTIF',
      metric2Val: '0',
      metric2Desc: 'Tercatat di sistem',
      metric3Label: 'ESTIMASI NILAI',
      metric3Val: 'Rp 0',
      metric3Desc: 'Berdasarkan filter aktif',
    }
  }
  if (tab === 'payments') {
    const items = data.items as AdminPaymentRecord[]
    const reviewCount = items.filter((p) => p.needsFinanceReview).length
    const settled = items.filter(
      (p) =>
        !p.needsFinanceReview &&
        (p.status === 'success' ||
          p.status === 'settlement' ||
          p.status === 'capture' ||
          p.providerStatus === 'settlement' ||
          p.providerStatus === 'capture'),
    )
    const totalAmount = settled.reduce((sum, p) => sum + (p.grossAmountIdr || 0), 0)
    const pendingCount = items.filter((p) => p.status === 'pending').length
    return {
      metric1Label: 'PENDAPATAN KOTOR (HALAMAN INI)',
      metric1Val: money(totalAmount),
      metric1Desc:
        reviewCount > 0
          ? `${settled.length} pembayaran bersih, ${reviewCount} perlu tinjauan`
          : `${settled.length} pembayaran berhasil (sebelum biaya MDR)`,
      metric2Label: 'TRANSAKSI SUKSES',
      metric2Val: `${settled.length} / ${items.length}`,
      metric2Desc: `${Math.round((settled.length / items.length) * 100)}% pembayaran bersih`,
      metric3Label: reviewCount > 0 ? 'PERLU TINJAUAN' : 'MENUNGGU PEMBAYARAN',
      metric3Val: reviewCount > 0 ? `${reviewCount}` : `${pendingCount}`,
      metric3Desc:
        reviewCount > 0
          ? `${pendingCount} pending · Cek dispute/refund Midtrans`
          : 'Pending di payment gateway',
    }
  }
  if (tab === 'bookings') {
    const items = data.items as AdminBookingRecord[]
    const confirmed = items.filter((b) => b.status === 'confirmed')
    const totalValue = confirmed.reduce((sum, b) => sum + (b.priceIdr || 0), 0)
    const pendingCount = items.filter((b) => b.status === 'pending_payment').length
    return {
      metric1Label: 'NILAI BOOKING',
      metric1Val: money(totalValue),
      metric1Desc: `${confirmed.length} booking terkonfirmasi`,
      metric2Label: 'BOOKING TERKONFIRMASI',
      metric2Val: `${confirmed.length} / ${items.length}`,
      metric2Desc: `${Math.round((confirmed.length / items.length) * 100)}% kehadiran terjadwal`,
      metric3Label: 'MENUNGGU BAYAR',
      metric3Val: `${pendingCount}`,
      metric3Desc: 'Hold tiket sementara',
    }
  }
  const items = data.items as AdminWalletRecord[]
  const totalBalance = items.reduce((sum, w) => sum + (w.balanceIdr || 0), 0)
  const activeCount = items.filter((w) => w.balanceIdr > 0).length
  const avgBalance = items.length ? Math.round(totalBalance / items.length) : 0
  return {
    metric1Label: 'TOTAL SALDO MEMBER',
    metric1Val: money(totalBalance),
    metric1Desc: `Dari ${items.length} akun dompet`,
    metric2Label: 'DOMPET DENGAN SALDO',
    metric2Val: `${activeCount} / ${items.length}`,
    metric2Desc: 'Memiliki deposit aktif',
    metric3Label: 'RATA-RATA SALDO',
    metric3Val: money(avgBalance),
    metric3Desc: 'Per akun terdaftar',
  }
}
