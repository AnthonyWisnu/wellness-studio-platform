import { useState, type Dispatch, type SetStateAction } from 'react'
import {
  api,
  ApiError,
  type Actor,
  type BookingCreated,
  type BookingOptions,
  type Session,
} from '../../shared/api'
import { useConfirm } from '../../shared/confirm-context'
import { errorMessage } from '../../shared/errors'
import type { ActivePayment } from './usePaymentWatcher'

type Options = {
  actor: Actor | null
  seatHoldMinutes?: number
  go: (path: string) => void
  show: (message: string) => void
  setBusy: Dispatch<SetStateAction<boolean>>
  loadSessions: () => Promise<void>
  loadCustomer: () => Promise<void>
}

export function useBooking({
  actor,
  seatHoldMinutes = 15,
  go,
  show,
  setBusy,
  loadSessions,
  loadCustomer,
}: Options) {
  const confirm = useConfirm()
  const [selected, setSelected] = useState<Session | null>(null)
  const [options, setOptions] = useState<BookingOptions | null>(null)
  const [choice, setChoice] = useState<'quota' | 'single'>('single')
  const [useBalance, setUseBalance] = useState(false)
  const [bookingKey, setBookingKey] = useState('')
  const [activePayment, setActivePayment] = useState<ActivePayment | null>(null)

  function setPaymentLink(value: ActivePayment | string | null) {
    if (!value) {
      setActivePayment(null)
    } else if (typeof value === 'string') {
      setActivePayment({ url: value, kind: 'booking', id: '' })
    } else {
      setActivePayment(value)
    }
  }

  async function openBooking(session: Session) {
    if (!actor) {
      go('/masuk')
      show('Masuk atau daftar untuk memesan kelas.')
      return
    }
    if (actor.role !== 'customer') {
      show('Booking tersedia untuk akun pelanggan.')
      return
    }
    setSelected(session)
    setOptions(null)
    setUseBalance(false)
    setBookingKey(crypto.randomUUID())
    try {
      const result = await api<BookingOptions>(`/sessions/${session.id}/booking-options`)
      setOptions(result)
      setChoice(result.quotaAvailable ? 'quota' : 'single')
    } catch (error) {
      setSelected(null)
      show(errorMessage(error))
    }
  }
  async function createBooking() {
    if (!selected || !options) return
    setBusy(true)
    try {
      const created = await api<BookingCreated>('/bookings', {
        method: 'POST',
        headers: { 'Idempotency-Key': bookingKey },
        body: {
          sessionId: selected.id,
          paymentChoice: choice,
          useBalance: choice === 'single' && useBalance,
        },
      })
      setSelected(null)
      await Promise.all([loadSessions(), loadCustomer()])
      go('/dashboard')
      if (created.payment?.redirectUrl) {
        setActivePayment({
          url: created.payment.redirectUrl,
          kind: 'booking',
          id: created.id,
          orderId: created.payment.orderId,
        })
        show(
          `Kursi ditahan ${seatHoldMinutes} menit. Silakan lanjutkan ke halaman pembayaran Midtrans.`,
        )
      } else if (created.status === 'pending_payment') {
        show(
          created.paymentNotice ||
            `Layanan Midtrans sedang sibuk. Kursi tertahan ${seatHoldMinutes} menit di Dashboard; pilih "Lanjutkan Bayar" atau "Batalkan" untuk melepas saldo.`,
        )
      } else {
        show('Booking berhasil dikonfirmasi.')
      }
    } catch (error) {
      if (error instanceof ApiError && (error.status === 0 || error.status >= 500)) {
        setSelected(null)
        await Promise.allSettled([loadSessions(), loadCustomer()])
      }
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  async function cancelBooking(id: string) {
    if (
      !(await confirm({
        title: 'Batalkan booking?',
        description:
          'Pengembalian jatah atau saldo mengikuti batas pembatalan studio. Periksa status booking setelah dibatalkan.',
        confirmLabel: 'Batalkan booking',
        tone: 'danger',
      }))
    )
      return
    setBusy(true)
    try {
      await api(`/bookings/${id}/cancel`, { method: 'POST' })
      await Promise.all([loadCustomer(), loadSessions()])
      show('Booking dibatalkan. Status jatah dan saldo sudah diperbarui.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  async function paymentAction(id: string, refresh: boolean) {
    setBusy(true)
    try {
      if (refresh) {
        await api(`/bookings/${id}/refresh-payment`, { method: 'POST' })
        await loadCustomer()
        await loadSessions()
        show('Status pembayaran diperbarui dari Midtrans.')
      } else {
        const detail = await api<{ id: string; redirectUrl: string | null; payment?: { orderId?: string } }>(`/bookings/${id}/resume-payment`, { method: 'POST' })
        if (!detail.redirectUrl)
          throw new Error('Tautan pembayaran tidak tersedia untuk booking ini.')
        setActivePayment({
          url: detail.redirectUrl,
          kind: 'booking',
          id,
        })
      }
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return {
    selected,
    setSelected,
    options,
    choice,
    setChoice,
    useBalance,
    setUseBalance,
    activePayment,
    setActivePayment,
    paymentLink: activePayment?.url ?? '',
    setPaymentLink,
    openBooking,
    createBooking,
    cancelBooking,
    paymentAction,
  }
}
