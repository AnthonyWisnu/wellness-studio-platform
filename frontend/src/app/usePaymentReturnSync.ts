import { useEffect } from 'react'
import { api } from '../shared/api'
import { paymentFeedback, type PaymentStatusResponse } from '../features/booking/payment-feedback'
import type { ActivePayment } from '../features/booking/usePaymentWatcher'

export function usePaymentReturnSync({
  seatHoldMinutes = 15,
  setActivePayment,
  loadCustomer,
  loadSessions,
  show,
}: {
  seatHoldMinutes?: number
  setActivePayment: (payment: ActivePayment | null) => void
  loadCustomer: () => Promise<void>
  loadSessions: () => Promise<void>
  show: (text: string) => void
}) {
  useEffect(() => {
    if (/^\/(events|event)\//.test(window.location.pathname)) return
    const searchParams = new URLSearchParams(window.location.search)
    const paymentResult = searchParams.get('payment')
    const orderId = searchParams.get('order_id')
    const transactionStatus = searchParams.get('transaction_status')

    if (!paymentResult && !orderId) return

    setActivePayment(null)
    const isSuccess =
      paymentResult === 'finish' ||
      transactionStatus === 'settlement' ||
      transactionStatus === 'capture'

    if (isSuccess && orderId) {
      show('Pembayaran Anda terdeteksi. Memverifikasi status pesanan secara otomatis...')
      void (async () => {
        try {
          const status = await api<PaymentStatusResponse>('/me/payments/sync-order', {
            method: 'POST',
            body: { orderId },
          })
          show(paymentFeedback(orderId.startsWith('PKG-') ? 'package' : 'booking', status).message)
        } catch {
          show(
            'Status pembayaran belum dapat diverifikasi. Buka riwayat transaksi untuk memeriksanya kembali.',
          )
        } finally {
          await Promise.allSettled([loadCustomer(), loadSessions()])
        }
      })()
    } else if (paymentResult === 'unfinish') {
      show(
        `Pembayaran belum diselesaikan. Anda dapat melanjutkannya sebelum batas waktu ${seatHoldMinutes} menit habis.`,
      )
      void Promise.all([loadCustomer(), loadSessions()])
    } else if (paymentResult === 'error') {
      show('Terjadi kendala pada proses pembayaran Midtrans.')
      void Promise.all([loadCustomer(), loadSessions()])
    }
    window.history.replaceState({}, '', window.location.pathname)
  }, [loadCustomer, loadSessions, seatHoldMinutes, setActivePayment, show])
}
