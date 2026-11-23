import type { CoachParticipant, CoachSession } from '../../shared/api'

export type CoachParticipantFilter = 'all' | 'pending' | 'lobby' | 'health'

export function isSessionOngoing(session: CoachSession, nowMs = Date.now()): boolean {
  if (session.status === 'cancelled') return false
  const start = new Date(session.startsAt).getTime()
  const end = new Date(session.endsAt).getTime()
  return nowMs >= start && nowMs <= end
}

export function isSessionHistory(session: CoachSession, nowMs = Date.now()): boolean {
  return session.status === 'cancelled' || new Date(session.endsAt).getTime() < nowMs
}

export function splitCoachSchedule(sessions: CoachSession[], todayStr: string, nowMs = Date.now()) {
  const todaySessions: CoachSession[] = []
  const nextSessions: CoachSession[] = []
  const historySessions: CoachSession[] = []

  for (const session of sessions) {
    if (isSessionHistory(session, nowMs)) {
      historySessions.push(session)
    } else if (session.localDate === todayStr || isSessionOngoing(session, nowMs)) {
      todaySessions.push(session)
    } else {
      nextSessions.push(session)
    }
  }

  todaySessions.sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
  nextSessions.sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
  historySessions.sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime())

  return { todaySessions, nextSessions, historySessions }
}

export function filterCoachParticipants(
  participants: CoachParticipant[],
  query: string,
  filter: CoachParticipantFilter,
): CoachParticipant[] {
  const normalized = query.trim().toLowerCase()
  return participants.filter((person) => {
    if (normalized) {
      const nameMatch = person.fullName.toLowerCase().includes(normalized)
      const lockerMatch = (person.lockerCode ?? '').toLowerCase().includes(normalized)
      if (!nameMatch && !lockerMatch) return false
    }
    if (filter === 'pending') return person.present === null
    if (filter === 'lobby') return Boolean(person.lobbyCheckedIn)
    if (filter === 'health') return Boolean(person.healthNote)
    return true
  })
}
