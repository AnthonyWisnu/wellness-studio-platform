import { ArrowRight, CreditCard } from 'lucide-react'
import type { PackagePurchase, Payment } from '../../shared/api'
import { formatDate, localDateTime, money } from '../../shared/format'
import type { ActivePayment } from '../booking/usePaymentWatcher'

type Props = {
  payments: Payment[]
  purchases: PackagePurchase[]
  timezone: string
  busy: boolean
  resumingPackage: string | null
  go: (path: string) => void
  onResumePackage: (id: string) => void
  onPaymentAction: (id: string, refresh: boolean) => void
  onSetPaymentLink: (payment: ActivePayment | string | null) => void
  onRefreshPackage: (id: string) => void
  onCancelPackage: (id: string) => void
}

function paymentStatusLabel(status: string) {
  if (status === 'success') return 'Berhasil'
  if (status === 'pending') return 'Menunggu'
  if (status === 'expired') return 'Kedaluwarsa'
  if (status === 'failed') return 'Gagal'
  return status
}

export function CustomerMembershipSection({
  payments,
  purchases,
  timezone,
  busy,
  resumingPackage,
  go,
  onResumePackage,
  onPaymentAction,
  onSetPaymentLink,
  onRefreshPackage,
  onCancelPackage,
}: Props) {
  return (
    <>
      <div className="live-section-head">
        <h2>Riwayat Pembayaran</h2>
      </div>
      <div className="panel">
        {payments.length ? (
          payments.slice(0, 8).map((row) => (
            <div className="live-payment-row" key={row.id}>
              <CreditCard size={18} />
              <span>{row.orderId}</span>
              <strong>{money(row.grossAmountIdr)}</strong>
              <span
                className={`tag ${row.status === 'success' ? 'tag-green' : row.status === 'pending' ? 'tag-gold' : 'tag-gray'}`}
              >
                {paymentStatusLabel(row.status)}
              </span>
              {row.status === 'pending' &&
                (row.packagePurchaseId || row.bookingId || row.eventSlug || row.redirectUrl) && (
                  <button
                    className="button button-primary"
                    style={{ padding: '0.3rem 0.75rem', fontSize: '0.82rem', marginLeft: 'auto' }}
                    onClick={() =>
                      row.packagePurchaseId
                        ? void onResumePackage(row.packagePurchaseId)
                        : row.bookingId
                          ? void onPaymentAction(row.bookingId, false)
                          : row.eventSlug
                            ? go(`/events/${row.eventSlug}?registration=${row.eventRegistrationId}`)
                            : row.redirectUrl
                              ? onSetPaymentLink(row.redirectUrl)
                              : undefined
                    }
                  >
                    Lanjutkan bayar
                  </button>
                )}
            </div>
          ))
        ) : (
          <p>Belum ada transaksi gateway.</p>
        )}
      </div>

      <section className="live-package-history">
        <div className="live-section-head">
          <h2>Paket Anda</h2>
          <button className="button button-outline" onClick={() => go('/membership')}>
            Lihat paket <ArrowRight size={15} />
          </button>
        </div>
        {purchases.length ? (
          <div className="live-booking-list">
            {purchases.map((purchase) => (
              <article className="panel live-booking" key={purchase.id}>
                <div>
                  <span className="eyebrow">
                    {purchase.durationMonths} BULAN · {money(purchase.amountIdr)}
                  </span>
                  <h3>
                    {purchase.status === 'paid'
                      ? 'Paket terbayar'
                      : purchase.status === 'pending_payment'
                        ? 'Menunggu pembayaran'
                        : 'Pembayaran tidak selesai'}
                  </h3>
                  <p>
                    {purchase.startsOn && purchase.endsOn
                      ? `Aktif ${formatDate(purchase.startsOn)} s/d ${formatDate(purchase.endsOn)}`
                      : purchase.expiresAt
                        ? `Masa aktif dimulai setelah pembayaran berhasil. Bayar sebelum ${localDateTime(purchase.expiresAt, timezone)}.`
                        : 'Masa aktif dimulai setelah pembayaran berhasil.'}
                  </p>
                </div>
                {purchase.status === 'pending_payment' && (
                  <div className="live-booking-actions">
                    {purchase.payment && (
                      <button
                        className="button button-primary"
                        disabled={Boolean(resumingPackage)}
                        onClick={() => void onResumePackage(purchase.id)}
                      >
                        Lanjutkan bayar
                      </button>
                    )}
                    <button
                      className="button button-text"
                      disabled={busy}
                      onClick={() => void onRefreshPackage(purchase.id)}
                    >
                      Perbarui status
                    </button>
                    <button
                      className="button button-outline"
                      disabled={busy}
                      onClick={() => void onCancelPackage(purchase.id)}
                    >
                      Batalkan pembelian
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="panel">
            <p style={{ margin: 0, color: 'var(--color-muted)' }}>
              Belum ada paket. Lihat pilihan membership untuk mulai berlangganan.
            </p>
          </div>
        )}
      </section>
    </>
  )
}
