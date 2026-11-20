import { useRef, type Dispatch, type SetStateAction } from 'react'
import { api, type Actor, type PackagePurchase } from '../../shared/api'
import { useConfirm } from '../../shared/confirm-context'
import { errorMessage } from '../../shared/errors'
import type { ActivePayment } from '../booking/usePaymentWatcher'

type Options = {
  actor: Actor | null
  go: (path: string) => void
  show: (message: string) => void
  setBusy: Dispatch<SetStateAction<boolean>>
  loadCustomer: () => Promise<void>
  loadSessions: () => Promise<void>
  setPaymentLink: (payment: ActivePayment | string | null) => void
}

export function useMembershipPurchase({
  actor,
  go,
  show,
  setBusy,
  loadCustomer,
  loadSessions,
  setPaymentLink,
}: Options) {
  const confirm = useConfirm()
  const purchaseKeys = useRef<Record<string, string>>({})
  async function buyPackage(optionId: string) {
    if (!actor) {
      go('/masuk')
      show('Masuk atau daftar untuk membeli paket.')
      return
    }
    if (actor.role !== 'customer') {
      show('Paket tersedia untuk pelanggan.')
      return
    }
    setBusy(true)
    const key = purchaseKeys.current[optionId] ?? crypto.randomUUID()
    purchaseKeys.current[optionId] = key
    try {
      const purchase = await api<PackagePurchase>('/me/membership-purchases', {
        method: 'POST',
        headers: { 'Idempotency-Key': key },
        body: { packageOptionId: optionId },
      })
      delete purchaseKeys.current[optionId]
      await loadCustomer()
      go('/dashboard')
      if (purchase.payment?.redirectUrl) {
        setPaymentLink({
          url: purchase.payment.redirectUrl,
          kind: 'package',
          id: purchase.id,
          orderId: purchase.payment.orderId,
        })
        show('Pembelian paket menunggu pembayaran melalui Midtrans.')
      } else show('Paket aktif. Tanggal dan jatah sudah diperbarui.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  async function refreshPackage(id: string) {
    setBusy(true)
    try {
      await api(`/me/membership-purchases/${id}/refresh-payment`, { method: 'POST' })
      await loadCustomer()
      await loadSessions()
      show('Status paket diperbarui dari Midtrans.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  async function cancelPendingPackage(id: string) {
    const ok = await confirm({
      title: 'Batalkan pembelian paket?',
      description:
        'Transaksi yang masih menunggu pembayaran akan dibatalkan agar Anda dapat memilih paket membership lain.',
      confirmLabel: 'Batalkan pembelian',
      tone: 'danger',
    })
    if (!ok) return
    setBusy(true)
    try {
      await api(`/me/membership-purchases/${id}/cancel-pending`, { method: 'POST' })
      setPaymentLink(null)
      await Promise.all([loadCustomer(), loadSessions()])
      show('Pembelian paket yang tertunda berhasil dibatalkan.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return { buyPackage, refreshPackage, cancelPendingPackage }
}
