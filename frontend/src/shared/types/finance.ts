export type PaymentListingSummary = {
  cleanRevenueIdr: number
  cleanCount: number
  pendingCount: number
  reviewCount: number
  reviewAmountIdr: number
}

export type BookingListingSummary = {
  confirmedRevenueIdr: number
  confirmedCount: number
  pendingCount: number
  cancelledCount: number
}

export type WalletListingSummary = {
  totalBalanceIdr: number
  positiveWalletsCount: number
}

export type WithdrawalSummary = {
  pendingCount: number
  pendingAmountIdr: number
  completedCount: number
  completedAmountIdr: number
  rejectedCount: number
  rejectedAmountIdr: number
}

export type PageResult<T, S = PaymentListingSummary> = {
  items: T[]
  page: number
  limit: number
  total: number
  summary?: S
}

export type AdminBookingRecord = {
  id: string
  customerId: string
  customerName: string
  customerEmail: string
  status: string
  source: string
  priceIdr: number
  walletReservedIdr: number
  gatewayDueIdr: number
  holdExpiresAt: string | null
  createdAt: string
  cancelledAt: string | null
  cancellationOrigin: string | null
  quotaRetained: boolean
  sessionId: string
  localDate: string
  startsAt: string
  title: string
  paymentStatus: string | null
  orderId: string | null
}

export type AdminPaymentRecord = {
  id: string
  orderId: string
  grossAmountIdr: number
  status: string
  providerStatus: string | null
  needsFinanceReview?: boolean
  reviewNote?: string | null
  createdAt: string
  updatedAt: string
  bookingId: string | null
  packagePurchaseId: string | null
  eventRegistrationId?: string | null
  kind: 'class' | 'package' | 'event'
  customerId: string
  customerName: string
  customerEmail: string
  classTitle: string | null
  localDate: string | null
  packageAmountIdr: number | null
  durationMonths: number | null
}

export type AdminPaymentSyncResult = {
  orderId: string
  paymentStatus?: string
  bookingStatus?: string
  purchaseStatus?: string
  eventStatus?: string
  providerStatus?: string
  needsFinanceReview?: boolean
  creditedBalanceIdr?: number
}

export type AdminWalletRecord = {
  customerId: string
  customerName: string
  customerEmail: string
  balanceIdr: number
  updatedAt: string
}

export type AdminWalletEntry = {
  id: string
  bookingId: string | null
  amountIdr: number
  balanceAfterIdr: number
  kind: string
  reference: string
  createdAt: string
}

export type AdminWalletLedger = PageResult<AdminWalletEntry, never> & { customer: AdminWalletRecord }
