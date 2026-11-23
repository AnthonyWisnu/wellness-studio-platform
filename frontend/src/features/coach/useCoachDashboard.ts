import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, type CoachParticipants, type CoachSession } from '../../shared/api'
import { useConfirm } from '../../shared/confirm-context'
import { errorMessage } from '../../shared/errors'
import { isSessionHistory, splitCoachSchedule } from './coach-schedule.utils'
import type { CoachCommunityEvent, CoachFilterTab, CoachSummary } from './types'

export function useCoachDashboard(
  section: string,
  timezone: string,
  show: (text: string) => void,
) {
  const confirm = useConfirm()
  const detailReqRef = useRef(0)
  const [date, setDate] = useState('')
  const [sessions, setSessions] = useState<CoachSession[]>([])
  const [summary, setSummary] = useState<CoachSummary | null>(null)
  const [coachEvents, setCoachEvents] = useState<CoachCommunityEvent[]>([])
  const [selected, setSelected] = useState<CoachSession | null>(null)
  const [details, setDetails] = useState<CoachParticipants | null>(null)
  const [loadingSessions, setLoadingSessions] = useState(false)
  const [loadingSummary, setLoadingSummary] = useState(false)
  const [loadingEvents, setLoadingEvents] = useState(false)
  const [loadingDetails, setLoadingDetails] = useState(false)
  const [busy, setBusy] = useState(false)
  const [filterTab, setFilterTab] = useState<CoachFilterTab>('upcoming')
  const [searchQuery, setSearchQuery] = useState('')

  const todayStr = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: timezone || 'Asia/Makassar' }).format(new Date())
    } catch {
      return new Date().toISOString().slice(0, 10)
    }
  }, [timezone])

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true)
    try {
      const rows = await api<CoachSession[]>(
        `/coach/sessions${date ? `?date=${encodeURIComponent(date)}` : ''}`,
      )
      setSessions(rows)
      setSelected((prev) => (prev ? (rows.find((s) => s.id === prev.id) ?? prev) : null))
    } finally {
      setLoadingSessions(false)
    }
  }, [date])

  useEffect(() => {
    if (section === 'attendance') void loadSessions().catch((error) => show(errorMessage(error)))
  }, [section, loadSessions, show])

  useEffect(() => {
    let active = true
    if (section === 'overview' || section === 'events') {
      setLoadingEvents(true)
      void api<CoachCommunityEvent[]>('/coach/events')
        .then((rows) => {
          if (active) setCoachEvents(rows)
        })
        .catch(() => {
          if (active) setCoachEvents([])
        })
        .finally(() => {
          if (active) setLoadingEvents(false)
        })
    }
    if (section === 'overview') {
      setLoadingSummary(true)
      void api<CoachSummary>('/coach/sessions/summary')
        .then((row) => {
          if (active) setSummary(row)
        })
        .catch((error) => {
          if (active) show(errorMessage(error))
        })
        .finally(() => {
          if (active) setLoadingSummary(false)
        })
    }
    return () => {
      active = false
    }
  }, [section, show])

  const openSession = useCallback(
    async (session: CoachSession) => {
      const reqId = ++detailReqRef.current
      setSelected(session)
      setDetails(null)
      setLoadingDetails(true)
      try {
        const res = await api<CoachParticipants>(`/coach/sessions/${session.id}/participants`)
        if (detailReqRef.current === reqId) setDetails(res)
      } catch (error) {
        if (detailReqRef.current === reqId) {
          setSelected(null)
          show(errorMessage(error))
        }
      } finally {
        if (detailReqRef.current === reqId) setLoadingDetails(false)
      }
    },
    [show],
  )

  function closeDetail() {
    detailReqRef.current++
    setSelected(null)
    setDetails(null)
    setLoadingDetails(false)
    void loadSessions().catch(() => undefined)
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
      show(present ? 'Peserta ditandai hadir.' : 'Peserta ditandai tidak hadir.')
      void loadSessions().catch(() => undefined)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function markAllPresent() {
    if (!selected || !details?.participants.length) return
    const unrecorded = details.participants.filter((p) => p.present === null)
    if (!unrecorded.length) {
      show('Seluruh peserta sudah memiliki catatan presensi.')
      return
    }
    const ok = await confirm({
      title: `Tandai ${unrecorded.length} peserta hadir?`,
      description:
        'Hanya peserta yang statusnya masih "Belum dicatat" yang akan ditandai Hadir. Peserta yang sudah ditandai Tidak hadir tidak akan diubah.',
      confirmLabel: 'Tandai hadir',
    })
    if (!ok) return

    setBusy(true)
    try {
      for (const participant of unrecorded) {
        await api(`/coach/sessions/${selected.id}/attendance/${participant.customerId}`, {
          method: 'PUT',
          body: { present: true },
        })
      }
      setDetails(await api<CoachParticipants>(`/coach/sessions/${selected.id}/participants`))
      show(`Berhasil mencatat ${unrecorded.length} peserta hadir.`)
      void loadSessions().catch(() => undefined)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const searchedSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return sessions.filter((session) => {
      if (date && session.localDate !== date) return false
      if (!q) return true
      return (
        session.title.toLowerCase().includes(q) ||
        (session.category || '').toLowerCase().includes(q)
      )
    })
  }, [sessions, searchQuery, date])

  const grouped = useMemo(
    () => splitCoachSchedule(searchedSessions, todayStr),
    [searchedSessions, todayStr],
  )

  const counts = useMemo(() => {
    const base = splitCoachSchedule(sessions, todayStr)
    return {
      today: base.todaySessions.length,
      upcoming: base.todaySessions.length + base.nextSessions.length,
      completed: base.historySessions.length,
    }
  }, [sessions, todayStr])

  const filteredSessions = useMemo(() => {
    if (date) return searchedSessions
    if (filterTab === 'today') return grouped.todaySessions
    if (filterTab === 'upcoming') return [...grouped.todaySessions, ...grouped.nextSessions]
    if (filterTab === 'completed') return grouped.historySessions
    return [...grouped.todaySessions, ...grouped.nextSessions, ...grouped.historySessions]
  }, [date, filterTab, grouped, searchedSessions])

  const canMark = Boolean(
    selected &&
      selected.status !== 'cancelled' &&
      !isSessionHistory({ ...selected, endsAt: new Date(new Date(selected.endsAt).getTime() + 24 * 60 * 60 * 1000).toISOString() }) &&
      Date.now() >= new Date(selected.startsAt).getTime(),
  )

  return {
    date,
    changeDate,
    sessions,
    filteredSessions,
    grouped,
    summary,
    coachEvents,
    selected,
    details,
    loadingSessions,
    loadingSummary,
    loadingEvents,
    loadingDetails,
    busy,
    filterTab,
    selectTab,
    searchQuery,
    setSearchQuery,
    todayStr,
    todayCount: counts.today,
    upcomingCount: counts.upcoming,
    completedCount: counts.completed,
    canMark,
    openSession,
    closeDetail,
    mark,
    markAllPresent,
  }
}
