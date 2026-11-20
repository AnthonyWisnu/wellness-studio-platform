import type { CoachSession } from '../../shared/api'

export type CoachFilterTab = 'all' | 'today' | 'upcoming' | 'completed'

export type CoachSummary = {
  assignedCount: number
  upcomingCount: number
  participantCount: number
  completedCount?: number
  attendedCount?: number
  sessions: CoachSession[]
}

export type CoachCommunityEvent = {
  id: string
  slug: string
  title: string
  description: string
  locationName: string
  locationAddress: string
  locationMapsUrl?: string
  startDate: string
  endDate: string
  localDate: string | null
  status: string
  bannerUrl: string | null
  activityId: string
  activityTitle: string
  activityCategory: string
  startTime: string
  endTime: string
  capacity: number
  registeredCount: number
}
