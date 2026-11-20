import type { ActivityInput, CommunityEvent } from './event-types'

export function initialEventActivities(event: CommunityEvent | null): ActivityInput[] {
  if (event?.activities?.length) {
    return event.activities.map((a) => ({
      id: a.id,
      localDate: a.localDate ?? undefined,
      classTypeId: a.classTypeId ?? undefined,
      coachId: a.coachId ?? undefined,
      isGuestCoach: a.isGuestCoach ?? false,
      guestCoachName: a.guestCoachName ?? undefined,
      title: a.title,
      category: a.category,
      coachName: a.coachName,
      startTime: a.startTime,
      endTime: a.endTime,
      capacity: a.capacity,
      priceIdr: a.priceIdr,
    }))
  }
  return [
    {
      title: 'Sesi Yoga Sunrise',
      category: 'Yoga',
      coachName: '',
      startTime: '06:30',
      endTime: '08:00',
      capacity: 30,
      priceIdr: 0,
    },
  ]
}

export function buildEventPayload(input: {
  title: string
  description: string
  locationName: string
  locationAddress: string
  locationMapsUrl: string
  startDate: string
  endDate: string
  status: 'draft' | 'published' | 'completed' | 'cancelled'
  activities: ActivityInput[]
}) {
  return {
    title: input.title.trim(),
    description: input.description.trim(),
    locationName: input.locationName.trim(),
    locationAddress: input.locationAddress.trim(),
    locationMapsUrl: input.locationMapsUrl.trim(),
    startDate: input.startDate,
    endDate: input.endDate || input.startDate,
    status: input.status,
    activities: input.activities.map((a) => ({
      id: a.id,
      localDate: a.localDate || input.startDate,
      classTypeId: a.classTypeId,
      coachId: a.coachId,
      isGuestCoach: a.isGuestCoach,
      guestCoachName: a.isGuestCoach ? a.guestCoachName?.trim() || undefined : undefined,
      title: a.title.trim(),
      category: a.category.trim(),
      coachName: a.coachName.trim(),
      startTime: a.startTime.trim(),
      endTime: a.endTime.trim(),
      capacity: Number(a.capacity),
      priceIdr: Number(a.priceIdr || 0),
    })),
  }
}
