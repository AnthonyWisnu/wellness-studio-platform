import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, type CoachParticipants, type CoachSession } from '../../shared/api'
import { errorMessage } from '../../shared/errors'
import type { CoachCommunityEvent, CoachFilterTab, CoachSummary } from './types'

export function useCoachDashboard(
  section: string,
  timezone: string,
  show: (text: string) => void,
) {
  const [date, setDate] = useState('')
  const [sessions, setSessions] = useState<CoachSession[]>([])
  const [summary, setSummary] = useState<CoachSummary | null>(null)
  const [coachEvents, setCoachEvents] = useState<CoachCommunityEvent[]>([])
  const [selected, setSelected] = useState<CoachSession | null>(null)
  const [details, setDetails] = useState<CoachParticipants | null>(null)
  const [busy, setBusy] = useState(false)
  const [filterTab, setFilterTab] = useState<CoachFilterTab>('all')
  const [searchQuery, setSearchQuery] = useState('')

  const todayStr = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: timezone || 'Asia/Makassar' }).format(new Date())
    } catch {
      return new Date().toISOString().slice(0, 10)
    }
  }, [timezone])

  const loadSessions = useCallback(async () => {
    const rows = await api<CoachSession[]>(
      `/coach/sessions${date ? `?date=${encodeURIComponent(date)}` : ''}`,
    )
    setSessions(rows)
    setSelected((prev) => (prev ? (rows.find((s) => s.id === prev.id) ?? null) : null))
  }, [date])

  useEffect(() => {
    if (section === 'attendance') void loadSessions().catch((error) => show(errorMessage(error)))
  }, [section, loadSessions, show])

  useEffect(() => {
    if (section === 'overview' || section === 'events') {
      void api<CoachCommunityEvent[]>('/coach/events')
        .then(setCoachEvents)
        .catch(() => setCoachEvents([]))
    }
    if (section === 'overview') {
      void api<CoachSummary>('/coach/sessions/summary')
        .then(setSummary)
        .catch((error) => show(errorMessage(error)))
    }
  }, [section, show])

  async function openSession(session: CoachSession) {
    setSelected(session)
    setDetails(null)
    try {
      setDetails(await api<CoachParticipants>(`/coach/sessions/${session.id}/participants`))
    } catch (error) {
      setSelected(null)
      show(errorMessage(error))
    }
  }

  function closeDetail() {
    setSelected(null)
    setDetails(null)
    void loadSessions()
  }

  function changeDate(nextDate: string) {
    setDate(nextDate)
    setSelected(null)
    setDetails(null)
  }

  function selectTab(tab: CoachFilterTab) {
    setFilterTab(tab)
    setDate('')
  }

  async function mark(customerId: string, present: boolean) {
    if (!selected) return
    setBusy(true)
    try {
      await api(`/coach/sessions/${selected.id}/attendance/${customerId}`, {
        method: 'PUT',
        body: { present },
      })
      setDetails(await api<CoachParticipants>(`/coach/sessions/${selected.id}/participants`))
      show('Absensi tersimpan.')
      void loadSessions()
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function markAllPresent() {
    if (!selected || !details?.participants.length) return
    const pending = details.participants.filter((p) => p.present !== true)
    if (!pending.length) {
      show('Semua peserta sudah berstatus hadir.')
      return
    }
    setBusy(true)
    try {
      for (const participant of pending) {
        await api(`/coach/sessions/${selected.id}/attendance/${participant.customerId}`, {
          method: 'PUT',
          body: { present: true },
        })
      }
      setDetails(await api<CoachParticipants>(`/coach/sessions/${selected.id}/participants`))
      show(`Berhasil mencatat ${pending.length} peserta hadir.`)
      void loadSessions()
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const todayCount = useMemo(
    () => sessions.filter((s) => s.localDate === todayStr).length,
    [sessions, todayStr],
  )
  const upcomingCount = useMemo(
    () => sessions.filter((s) => new Date(s.endsAt).getTime() >= Date.now() && s.status !== 'cancelled').length,
    [sessions],
  )
  const completedCount = useMemo(
    () => sessions.filter((s) => new Date(s.endsAt).getTime() < Date.now() || s.status === 'cancelled').length,
    [sessions],
  )

  const filteredSessions = useMemo(() => {
    return sessions.filter((session) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchTitle = session.title.toLowerCase().includes(q)
        const matchCat = (session.category || '').toLowerCase().includes(q)
        if (!matchTitle && !matchCat) return false
      }
      if (date) return session.localDate === date
      if (filterTab === 'today') return session.localDate === todayStr
      if (filterTab === 'upcoming') {
        return new Date(session.endsAt).getTime() >= Date.now() && session.status !== 'cancelled'
      }
      if (filterTab === 'completed') {
        return new Date(session.endsAt).getTime() < Date.now() || session.status === 'cancelled'
      }
      return true
    })
  }, [sessions, searchQuery, date, filterTab, todayStr])

  const canMark = Boolean(
    selected &&
      selected.status !== 'cancelled' &&
      Date.now() >= new Date(selected.startsAt).getTime() &&
      Date.now() <= new Date(selected.endsAt).getTime() + 24 * 60 * 60 * 1000,
  )

  return {
    date,
    changeDate,
    sessions,
    filteredSessions,
    summary,
    coachEvents,
    selected,
    details,
    busy,
    filterTab,
    selectTab,
    searchQuery,
    setSearchQuery,
    todayStr,
    todayCount,
    upcomingCount,
    completedCount,
    canMark,
    openSession,
    closeDetail,
    mark,
    markAllPresent,
  }
}
