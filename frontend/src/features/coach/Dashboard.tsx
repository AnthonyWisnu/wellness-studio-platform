import '../dashboard/Panels.css'
import './CoachPanel.css'
import { CoachEventsSection } from './CoachEventsSection'
import { CoachOverview } from './CoachOverview'
import { CoachSessionDetail } from './CoachSessionDetail'
import { CoachSessionsList } from './CoachSessionsList'
import { useCoachDashboard } from './useCoachDashboard'

export function CoachDashboard({
  section,
  timezone,
  show,
  go,
}: {
  section: string
  timezone: string
  show: (text: string) => void
  go: (path: string) => void
}) {
  const state = useCoachDashboard(section, timezone, show)

  return (
    <section className="coach-shell">
      {section === 'overview' ? (
        <CoachOverview
          summary={state.summary}
          coachEvents={state.coachEvents}
          loadingSummary={state.loadingSummary}
          loadingEvents={state.loadingEvents}
          todayStr={state.todayStr}
          timezone={timezone}
          go={go}
          onOpenSession={(session) => void state.openSession(session)}
        />
      ) : section === 'events' ? (
        <CoachEventsSection events={state.coachEvents} loading={state.loadingEvents} timezone={timezone} />
      ) : !state.selected ? (
        <CoachSessionsList
          sessions={state.sessions}
          filteredSessions={state.filteredSessions}
          todaySessions={state.grouped.todaySessions}
          nextSessions={state.grouped.nextSessions}
          historySessions={state.grouped.historySessions}
          loading={state.loadingSessions}
          filterTab={state.filterTab}
          date={state.date}
          searchQuery={state.searchQuery}
          todayStr={state.todayStr}
          todayCount={state.todayCount}
          upcomingCount={state.upcomingCount}
          completedCount={state.completedCount}
          timezone={timezone}
          onSelectTab={state.selectTab}
          onChangeDate={state.changeDate}
          onChangeSearch={state.setSearchQuery}
          onOpenSession={(session) => void state.openSession(session)}
        />
      ) : (
        <CoachSessionDetail
          session={state.selected}
          details={state.details}
          loading={state.loadingDetails}
          timezone={timezone}
          canMark={state.canMark}
          busy={state.busy}
          onBack={state.closeDetail}
          onMark={(customerId, present) => void state.mark(customerId, present)}
          onMarkAllPresent={() => void state.markAllPresent()}
        />
      )}
    </section>
  )
}
