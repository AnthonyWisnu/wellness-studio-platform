import { useState } from 'react'
import { api, type Actor, type Booking, type Membership, type PackagePurchase, type Payment } from '../../shared/api'
import { errorMessage } from '../../shared/errors'
import type { ActivePayment } from '../booking/usePaymentWatcher'
import { CustomerBookingsSection } from './CustomerBookingsSection'
import { CustomerMembershipSection } from './CustomerMembershipSection'
import { CustomerOverview } from './CustomerOverview'
import { CustomerLockerPanel } from './Locker'
import { CustomerProfilePanel } from './Profile'
import { TicketModal } from './TicketModal'
import { CustomerWalletPanel } from './Wallet'

type Props = {
  onWalletChanged: () => Promise<void>
  section: string
  actor: Actor
  member: boolean
  quota: Membership['quota'][number] | undefined
  balance: number
  bookings: Booking[]
  payments: Payment[]
  purchases: PackagePurchase[]
  timezone: string
  studioName?: string
  healthRetentionDays?: number
  minWithdrawalIdr?: number
  busy: boolean
  go: (path: string) => void
  paymentAction: (id: string, refresh: boolean) => void
  cancelBooking: (id: string) => void
  setPaymentLink: (payment: ActivePayment | string | null) => void
  refreshPackage: (id: string) => void
  cancelPackage: (id: string) => void
  show: (message: string) => void
  onNameChanged: (name: string) => void
  onAvatarChanged?: (url: string | null) => void
  onAccountDeleted: () => void
}

export function CustomerDashboard({
  onWalletChanged,
  section,
  actor,
  member,
  quota,
  balance,
  bookings,
  payments,
  purchases,
  timezone,
  studioName,
  healthRetentionDays = 90,
  minWithdrawalIdr = 10000,
  busy,
  go,
  paymentAction,
  cancelBooking,
  setPaymentLink,
  refreshPackage,
  cancelPackage,
  show,
  onNameChanged,
  onAvatarChanged,
  onAccountDeleted,
}: Props) {
  const [ticketBooking, setTicketBooking] = useState<Booking | null>(null)
  const [resumingPackage, setResumingPackage] = useState<string | null>(null)

  async function resumePackage(id: string) {
    if (resumingPackage) return
    setResumingPackage(id)
    try {
      const payment = await api<{ redirectUrl: string; orderId: string }>(
        `/me/membership-purchases/${id}/resume-payment`,
        { method: 'POST' },
      )
      setPaymentLink({ kind: 'package', id, url: payment.redirectUrl, orderId: payment.orderId })
    } catch (error) {
      show(errorMessage(error, 'Pembayaran belum dapat dilanjutkan.'))
    } finally {
      setResumingPackage(null)
    }
  }

  return (
    <>
      {section === 'overview' && (
        <CustomerOverview
          member={member}
          quota={quota}
          balance={balance}
          bookings={bookings}
          timezone={timezone}
          go={go}
          onOpenTicket={setTicketBooking}
        />
      )}
      {(section === 'overview' || section === 'bookings') && (
        <CustomerBookingsSection
          overview={section === 'overview'}
          bookings={bookings}
          timezone={timezone}
          busy={busy}
          go={go}
          onOpenTicket={setTicketBooking}
          onPaymentAction={paymentAction}
          onCancelBooking={cancelBooking}
        />
      )}
      {section === 'membership' && (
        <CustomerMembershipSection
          payments={payments}
          purchases={purchases}
          timezone={timezone}
          busy={busy}
          resumingPackage={resumingPackage}
          go={go}
          onResumePackage={(id) => void resumePackage(id)}
          onPaymentAction={paymentAction}
          onSetPaymentLink={setPaymentLink}
          onRefreshPackage={refreshPackage}
          onCancelPackage={cancelPackage}
        />
      )}
      {section === 'wallet' && (
        <>
          <CustomerWalletPanel
            balance={balance}
            timezone={timezone}
            minWithdrawalIdr={minWithdrawalIdr}
            show={show}
            onChanged={onWalletChanged}
          />
          {member && <CustomerLockerPanel show={show} />}
        </>
      )}
      {section === 'profile' && (
        <CustomerProfilePanel
          actor={actor}
          timezone={timezone}
          healthRetentionDays={healthRetentionDays}
          onNameChanged={onNameChanged}
          onAvatarChanged={onAvatarChanged}
          onAccountDeleted={onAccountDeleted}
          show={show}
        />
      )}
      {ticketBooking && (
        <TicketModal
          booking={ticketBooking}
          actor={actor}
          timezone={timezone}
          studioName={studioName}
          onClose={() => setTicketBooking(null)}
        />
      )}
    </>
  )
}
