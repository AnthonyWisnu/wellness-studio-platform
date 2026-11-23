export type Policy = {
  guestScheduleDays: number
  memberScheduleDays: number
  bookingCutoffMinutes: number
  cancellationCutoffMinutes: number
  seatHoldMinutes: number
  monthlyClassQuota: number
  lockerEnabled: boolean
  healthRetentionDays?: number
  minWithdrawalIdr?: number
  bookingCodePrefix?: string
}

export type AdminSession = {
  id: string
  class_type_id: string
  coach_id: string
  local_date: string
  starts_at: string
  ends_at: string
  status: string
  capacity: number
  price_idr: number
  title: string
  coach_name: string
}

export type AdminClassType = {
  id: string
  title: string
  category: string
  level: 'beginner' | 'intermediate_1' | 'intermediate_2'
  description: string
  duration_minutes: number
  default_capacity: number
  default_price_idr: number
  active: boolean
  deleted_at?: string | null
}

export type AdminPackageOption = {
  id: string
  duration_months: number
  price_idr: number
  active: boolean
  deleted_at?: string | null
}

export type AdminScheduleRule = {
  id: string
  class_type_id: string
  coach_id: string
  iso_weekday: number
  local_start_time: string
  starts_on: string
  ends_on: string
  capacity: number
  price_idr: number
  title: string
  coach_name: string
  active?: boolean
}

export type AttentionSessionAlert = {
  id: string
  title: string
  localDate: string
  startsAt: string
  capacity: number
  booked: number
  occupancyPct: number
  kind: 'empty' | 'almost_full'
}

export type ExecutiveMetricsResponse = {
  generatedAt?: string
  totalRevenueIdr: number
  monthlyRevenueIdr: number
  cleanRevenueIdr?: number
  monthlyCleanRevenueIdr?: number
  monthlyTransactionsCount: number
  monthlyCleanTransactionsCount?: number
  totalTransactionsCount: number
  disputedTransactionsCount?: number
  disputedAmountIdr?: number
  avgOccupancyPct: number
  weeklyAvgOccupancyPct?: number
  weeklyOccupancy: Array<{
    date: string
    label: string
    pct: number
    capacity: number
    booked: number
  }>
  eventLeadsCount: number
  totalEventRegistrations: number
  activeCoaches: number
  pendingPayoutCount: number
  pendingPayoutAmountIdr: number
  completedPayoutCount?: number
  completedPayoutAmountIdr?: number
  monthlyCompletedPayoutAmountIdr?: number
  totalWalletLiabilityIdr: number
  categoryBasis?: 'bookings' | 'sessions'
  categories: Array<{
    name: string
    sessionCount: number
    bookingCount?: number
    pct: number
    color: string
  }>
  actionAlerts?: {
    attentionSessions: AttentionSessionAlert[]
    hasUnpublishedCmsDraft: boolean
    midtransConfigured: boolean
  }
}
