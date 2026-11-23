import type {
  AdminBookingRecord,
  AdminPaymentRecord,
  AdminWalletRecord,
  BookingListingSummary,
  PaymentListingSummary,
  WalletListingSummary,
  WithdrawalSummary,
} from '../../../shared/api'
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
  metric3Tone?: 'normal' | 'warning' | 'danger'
}

export function computeFinanceKpi(
  tab: Tab,
  data: Listing | null,
  withdrawalSummary?: WithdrawalSummary | null,
): FinanceKpi {
  if (tab === 'withdrawals') {
    const s = withdrawalSummary
    if (!s) {
      return {
        metric1Label: 'MENUNGGU TRANSFER',
        metric1Val: 'Memuat...',
        metric1Desc: 'Menghitung antrean pengajuan penarikan',
        metric2Label: 'SELESAI DITRANSFER',
        metric2Val: 'Memuat...',
        metric2Desc: 'Akumulasi pencairan yang telah diproses',
        metric3Label: 'PENGAJUAN DITOLAK',
        metric3Val: '...',
        metric3Desc: 'Saldo dikembalikan otomatis ke dompet member',
      }
    }
    return {
      metric1Label: 'MENUNGGU TRANSFER',
      metric1Val: money(s.pendingAmountIdr),
      metric1Desc:
        s.pendingCount > 0
          ? `${s.pendingCount} pengajuan aktif menunggu verifikasi transfer`
          : 'Tidak ada antrean transfer tertunda',
      metric2Label: 'SELESAI DITRANSFER',
      metric2Val: money(s.completedAmountIdr),
      metric2Desc: `${s.completedCount} pengajuan telah diselesaikan dengan bukti/referensi`,
      metric3Label: 'PENGAJUAN DITOLAK',
      metric3Val: String(s.rejectedCount),
      metric3Desc:
        s.rejectedCount > 0
          ? `Senilai ${money(s.rejectedAmountIdr)} dikembalikan ke saldo member`
          : 'Belum ada pengajuan yang ditolak',
      metric3Tone: s.pendingCount > 0 ? 'warning' : 'normal',
    }
  }

  if (!data) {
    return {
      metric1Label: 'MEMUAT DATA',
      metric1Val: '...',
      metric1Desc: 'Menghitung ringkasan berdasarkan filter aktif',
      metric2Label: 'TOTAL CATATAN',
      metric2Val: '...',
      metric2Desc: 'Menunggu respons server',
      metric3Label: 'STATUS FILTER',
      metric3Val: '-',
      metric3Desc: 'Berdasarkan filter aktif',
    }
  }

  if (tab === 'payments') {
    const summary = data.summary as PaymentListingSummary | undefined
    if (summary) {
      const ratio = data.total > 0 ? Math.round((summary.cleanCount / data.total) * 100) : 0
      return {
        metric1Label: 'PENDAPATAN BERSIH (FILTER AKTIF)',
        metric1Val: money(summary.cleanRevenueIdr),
        metric1Desc:
          summary.reviewCount > 0
            ? `${summary.cleanCount} transaksi bersih, ${summary.reviewCount} perlu tinjauan (sebelum MDR)`
            : `${summary.cleanCount} pembayaran berhasil dari seluruh hasil filter (sebelum MDR)`,
        metric2Label: 'TRANSAKSI BERSIH',
        metric2Val: `${summary.cleanCount} / ${data.total}`,
        metric2Desc: `${ratio}% bebas sengketa pada filter aktif`,
        metric3Label: summary.reviewCount > 0 ? 'PERLU TINJAUAN' : 'MENUNGGU PEMBAYARAN',
        metric3Val: summary.reviewCount > 0 ? `${summary.reviewCount}` : `${summary.pendingCount}`,
        metric3Desc:
          summary.reviewCount > 0
            ? `Senilai ${money(summary.reviewAmountIdr)} · ${summary.pendingCount} pending`
            : 'Transaksi masih menunggu pembayaran Midtrans',
        metric3Tone: summary.reviewCount > 0 ? 'danger' : summary.pendingCount > 0 ? 'warning' : 'normal',
      }
    }
    const items = data.items as AdminPaymentRecord[]
    const reviewCount = items.filter((p) => p.needsFinanceReview).length
    const settled = items.filter((p) => !p.needsFinanceReview && p.status === 'success')
    const totalAmount = settled.reduce((sum, p) => sum + (p.grossAmountIdr || 0), 0)
    const pendingCount = items.filter((p) => p.status === 'pending').length
    return {
      metric1Label: 'PENDAPATAN BERSIH (HALAMAN INI)',
      metric1Val: money(totalAmount),
      metric1Desc: `${settled.length} pembayaran berhasil (sebelum MDR)`,
      metric2Label: 'TRANSAKSI SUKSES',
      metric2Val: `${settled.length} / ${items.length}`,
      metric2Desc: items.length ? `${Math.round((settled.length / items.length) * 100)}% pembayaran bersih` : '0%',
      metric3Label: reviewCount > 0 ? 'PERLU TINJAUAN' : 'MENUNGGU PEMBAYARAN',
      metric3Val: reviewCount > 0 ? `${reviewCount}` : `${pendingCount}`,
      metric3Desc: reviewCount > 0 ? `${pendingCount} pending · Cek sengketa Midtrans` : 'Pending di payment gateway',
      metric3Tone: reviewCount > 0 ? 'danger' : 'normal',
    }
  }

  if (tab === 'bookings') {
    const summary = data.summary as BookingListingSummary | undefined
    if (summary) {
      const ratio = data.total > 0 ? Math.round((summary.confirmedCount / data.total) * 100) : 0
      return {
        metric1Label: 'NILAI BOOKING TERKONFIRMASI',
        metric1Val: money(summary.confirmedRevenueIdr),
        metric1Desc: `Dari ${summary.confirmedCount} booking terkonfirmasi pada filter aktif`,
        metric2Label: 'BOOKING TERKONFIRMASI',
        metric2Val: `${summary.confirmedCount} / ${data.total}`,
        metric2Desc: `${ratio}% tingkat konfirmasi pada filter aktif`,
        metric3Label: 'MENUNGGU BAYAR & BATAL',
        metric3Val: `${summary.pendingCount} / ${summary.cancelledCount}`,
        metric3Desc: `${summary.pendingCount} hold bayar · ${summary.cancelledCount} dibatalkan`,
        metric3Tone: summary.pendingCount > 0 ? 'warning' : 'normal',
      }
    }
    const items = data.items as AdminBookingRecord[]
    const confirmed = items.filter((b) => b.status === 'confirmed')
    return {
      metric1Label: 'NILAI BOOKING',
      metric1Val: money(confirmed.reduce((sum, b) => sum + (b.priceIdr || 0), 0)),
      metric1Desc: `${confirmed.length} booking terkonfirmasi`,
      metric2Label: 'BOOKING TERKONFIRMASI',
      metric2Val: `${confirmed.length} / ${items.length}`,
      metric2Desc: 'Pada halaman aktif',
      metric3Label: 'MENUNGGU BAYAR',
      metric3Val: `${items.filter((b) => b.status === 'pending_payment').length}`,
      metric3Desc: 'Hold tiket sementara',
    }
  }

  const walletSummary = data.summary as WalletListingSummary | undefined
  if (walletSummary) {
    const avgPositive =
      walletSummary.positiveWalletsCount > 0
        ? Math.round(walletSummary.totalBalanceIdr / walletSummary.positiveWalletsCount)
        : 0
    return {
      metric1Label: 'TOTAL SALDO MEMBER',
      metric1Val: money(walletSummary.totalBalanceIdr),
      metric1Desc: `Akumulasi kewajiban saldo di ${data.total} akun pelanggan`,
      metric2Label: 'DOMPET BERSALDO AKTIF',
      metric2Val: `${walletSummary.positiveWalletsCount} / ${data.total}`,
      metric2Desc: 'Akun dengan saldo kredit lebih dari Rp0',
      metric3Label: 'RATA-RATA SALDO AKTIF',
      metric3Val: money(avgPositive),
      metric3Desc: 'Rata-rata per akun bersaldo aktif',
    }
  }

  const items = data.items as AdminWalletRecord[]
  const totalBalance = items.reduce((sum, w) => sum + (w.balanceIdr || 0), 0)
  const activeCount = items.filter((w) => w.balanceIdr > 0).length
  return {
    metric1Label: 'TOTAL SALDO MEMBER',
    metric1Val: money(totalBalance),
    metric1Desc: `Dari ${items.length} akun dompet`,
    metric2Label: 'DOMPET DENGAN SALDO',
    metric2Val: `${activeCount} / ${items.length}`,
    metric2Desc: 'Memiliki deposit aktif',
    metric3Label: 'RATA-RATA SALDO',
    metric3Val: money(items.length ? Math.round(totalBalance / items.length) : 0),
    metric3Desc: 'Per akun terdaftar',
  }
}
