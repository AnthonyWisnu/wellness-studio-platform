import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  FileEdit,
  Radio,
  Wallet,
} from 'lucide-react'
import type { ExecutiveMetricsResponse } from '../../../shared/api'
import { localTime, money } from '../../../shared/format'

type Props = {
  data: ExecutiveMetricsResponse
  timezone: string
  go?: (path: string) => void
}

type AlertItem = {
  id: string
  tone: 'danger' | 'warning' | 'info'
  icon: typeof AlertTriangle
  title: string
  detail: string
  ctaLabel: string
  path: string
}

export function ActionRequiredBanner({ data, timezone, go }: Props) {
  const alerts: AlertItem[] = []
  const disputedCount = data.disputedTransactionsCount ?? 0
  const disputedAmount = data.disputedAmountIdr ?? 0

  if (disputedCount > 0) {
    alerts.push({
      id: 'disputed-tx',
      tone: 'danger',
      icon: AlertTriangle,
      title: `${disputedCount} transaksi perlu tinjauan keuangan`,
      detail: `Senilai ${money(disputedAmount)} berstatus sengketa atau refund dari Midtrans.`,
      ctaLabel: 'Tinjau Transaksi',
      path: '/dashboard/finance?tab=payments&needsReview=true',
    })
  }

  if (data.pendingPayoutCount > 0) {
    alerts.push({
      id: 'pending-payouts',
      tone: 'warning',
      icon: Wallet,
      title: `${data.pendingPayoutCount} pengajuan penarikan menunggu verifikasi`,
      detail: `Total antrean pencairan sebesar ${money(data.pendingPayoutAmountIdr)}.`,
      ctaLabel: 'Buka Antrean',
      path: '/dashboard/finance?tab=withdrawals',
    })
  }

  if (data.actionAlerts && !data.actionAlerts.midtransConfigured) {
    alerts.push({
      id: 'midtrans-missing',
      tone: 'warning',
      icon: Radio,
      title: 'Gerbang Midtrans belum dikonfigurasi',
      detail: 'Pembayaran daring tidak dapat diproses hingga kredensial Midtrans disimpan.',
      ctaLabel: 'Atur Midtrans',
      path: '/dashboard/payment',
    })
  }

  const attentionSessions = data.actionAlerts?.attentionSessions ?? []
  if (attentionSessions.length > 0) {
    const emptyCount = attentionSessions.filter((s) => s.kind === 'empty').length
    const almostFullCount = attentionSessions.filter((s) => s.kind === 'almost_full').length
    const preview = attentionSessions
      .slice(0, 2)
      .map((s) => `${s.title} (${localTime(s.startsAt, timezone)}, ${s.booked}/${s.capacity})`)
      .join(' · ')
    const summaryParts: string[] = []
    if (emptyCount > 0) summaryParts.push(`${emptyCount} sesi kosong`)
    if (almostFullCount > 0) summaryParts.push(`${almostFullCount} sesi hampir penuh`)

    alerts.push({
      id: 'attention-sessions',
      tone: 'warning',
      icon: CalendarClock,
      title: `Perhatian jadwal 48 jam ke depan: ${summaryParts.join(', ')}`,
      detail: preview,
      ctaLabel: 'Kelola Sesi',
      path: '/dashboard/manage',
    })
  }

  if (data.actionAlerts?.hasUnpublishedCmsDraft) {
    alerts.push({
      id: 'cms-draft',
      tone: 'info',
      icon: FileEdit,
      title: 'Ada draf Konten Publik yang belum diterbitkan',
      detail: 'Perubahan situs publik masih tersimpan sebagai draf dan belum tampil ke pengunjung.',
      ctaLabel: 'Buka Konten Publik',
      path: '/dashboard/content',
    })
  }

  if (alerts.length === 0) {
    return (
      <div className="cockpit-alerts-ok" role="status">
        <CheckCircle2 size={18} aria-hidden="true" />
        <span>
          Tidak ada tindakan mendesak. Transaksi pembayaran, antrean pencairan, jadwal 48 jam, dan integrasi studio dalam kondisi aman.
        </span>
      </div>
    )
  }

  return (
    <section className="cockpit-alerts-card" aria-label="Perlu tindakan segera">
      <div className="card-head">
        <div>
          <h3>Perlu Tindakan Segera ({alerts.length})</h3>
          <p>Prioritas operasional yang memerlukan pengecekan pemilik studio.</p>
        </div>
      </div>
      <div className="cockpit-alert-list">
        {alerts.map((item) => {
          const Icon = item.icon
          return (
            <div key={item.id} className={`cockpit-alert-row tone-${item.tone}`}>
              <div className="cockpit-alert-body">
                <Icon size={18} className="cockpit-alert-icon" aria-hidden="true" />
                <div className="cockpit-alert-text">
                  <strong>{item.title}</strong>
                  <span>{item.detail}</span>
                </div>
              </div>
              <button
                type="button"
                className="button button-outline cockpit-alert-cta"
                onClick={() => go?.(item.path)}
              >
                {item.ctaLabel} <ArrowUpRight size={14} aria-hidden="true" />
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}
