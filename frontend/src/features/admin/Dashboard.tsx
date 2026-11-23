import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useState,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from 'react'
import {
  api,
  type Actor,
  type AdminSession,
  type Packages,
  type PaymentSettings,
  type Policy,
  type Studio,
  type SiteDocument,
} from '../../shared/api'
import type { AdminTab } from './admin-types'
import { AdminSummary } from './AdminSummary'
import { SuperadminOverview } from './SuperadminOverview'
import { AdminPaymentSettings, AdminPolicy } from './AdminSettings'
import './Management.css'
import { useConfirm } from '../../shared/confirm-context'
import { errorMessage } from '../../shared/errors'

const AdminAttendancePanel = lazy(() =>
  import('./Attendance').then((m) => ({ default: m.AdminAttendancePanel })),
)
const AdminAccountsPanel = lazy(() =>
  import('./Accounts').then((m) => ({ default: m.AdminAccountsPanel })),
)
const AdminClassTypesPanel = lazy(() =>
  import('./ClassTypes').then((m) => ({ default: m.AdminClassTypesPanel })),
)
const AdminPackagesPanel = lazy(() =>
  import('./Packages').then((m) => ({ default: m.AdminPackagesPanel })),
)
const AdminRulesPanel = lazy(() =>
  import('./Rules').then((m) => ({ default: m.AdminRulesPanel })),
)
const AdminSessionsPanel = lazy(() =>
  import('./Sessions').then((m) => ({ default: m.AdminSessionsPanel })),
)
const SiteEditor = lazy(() =>
  import('./site/SiteEditor').then((m) => ({ default: m.SiteEditor })),
)
const AdminLockersPanel = lazy(() =>
  import('./Lockers').then((m) => ({ default: m.AdminLockersPanel })),
)
const EventsManagement = lazy(() =>
  import('./events/EventsManagement').then((m) => ({ default: m.EventsManagement })),
)
const AdminFinancePanel = lazy(() =>
  import('./Finance').then((m) => ({ default: m.AdminFinancePanel })),
)
const AdminLegalPanel = lazy(() =>
  import('./legal/AdminLegalPanel').then((m) => ({ default: m.AdminLegalPanel })),
)

type Props = {
  actor?: Actor
  adminTab: AdminTab
  timezone: string
  show: (message: string) => void
  go?: (path: string) => void
  loadSessions: () => Promise<void>
  setPackages: Dispatch<SetStateAction<Packages | null>>
  setStudio: Dispatch<SetStateAction<Studio | null>>
  setSite: Dispatch<SetStateAction<SiteDocument | null>>
}
export type AdminDashboardSummary = {
  upcomingCount: number
  todayCount: number
  coachCount: number
  sessions: AdminSession[]
}

export function AdminDashboard({
  actor,
  adminTab,
  timezone,
  show,
  go,
  loadSessions,
  setPackages,
  setStudio,
  setSite,
}: Props) {
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)
  const [policy, setPolicy] = useState<Policy | null>(null)
  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null)
  const [policyLoading, setPolicyLoading] = useState(false)
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings | null>(null)
  const [gatewayForm, setGatewayForm] = useState({
    merchantId: '',
    clientKey: '',
    serverKey: '',
    signatureKey: '',
  })

  const canPolicy =
    actor?.role === 'superadmin' || Boolean(actor?.permissions?.includes('studio_policy'))
  const canSummary =
    actor?.role !== 'superadmin' &&
    ['classes_schedule', 'front_desk', 'lockers'].some((perm) =>
      actor?.permissions?.includes(perm),
    )

  const loadSummary = useCallback(async () => {
    if (!canSummary) return
    const nextSummary = await api<AdminDashboardSummary>('/admin/dashboard-summary').catch(() => null)
    if (nextSummary) setSummary(nextSummary)
  }, [canSummary])

  const loadPolicy = useCallback(async () => {
    if (!canPolicy) return
    setPolicyLoading(true)
    try {
      const nextPolicy = await api<Policy>('/admin/policies')
      setPolicy(nextPolicy)
    } catch {
      // Ditangani state kosong pada panel kebijakan
    } finally {
      setPolicyLoading(false)
    }
  }, [canPolicy])

  const loadPaymentSettings = useCallback(async () => {
    if (actor?.role !== 'superadmin') return
    const nextSettings = await api<PaymentSettings>('/admin/payment-settings').catch(() => null)
    if (nextSettings) setPaymentSettings(nextSettings)
  }, [actor?.role])

  useEffect(() => {
    if (adminTab === 'sessions') void loadSummary()
    if (adminTab === 'policy' && !policy) void loadPolicy()
    if (adminTab === 'payment' && !paymentSettings) void loadPaymentSettings()
  }, [adminTab, policy, paymentSettings, loadSummary, loadPolicy, loadPaymentSettings])

  async function cancelStudioSession(id: string) {
    if (
      !(await confirm({
        title: 'Batalkan sesi kelas?',
        description:
          'Sesi akan dibatalkan dan hak seluruh peserta dikembalikan sesuai aturan studio.',
        confirmLabel: 'Batalkan sesi',
        tone: 'danger',
      }))
    )
      return
    setBusy(true)
    try {
      await api(`/admin/sessions/${id}/cancel`, { method: 'POST' })
      await Promise.all([loadSummary(), loadSessions()])
      show('Sesi dibatalkan dan hak peserta diproses.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  async function savePolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!policy) return
    setBusy(true)
    try {
      const saved = await api<Policy>('/admin/policies', { method: 'PATCH', body: policy })
      setPolicy(saved)
      setStudio((current) =>
        current
          ? {
              ...current,
              guestScheduleDays: saved.guestScheduleDays,
              memberScheduleDays: saved.memberScheduleDays,
              bookingCutoffMinutes: saved.bookingCutoffMinutes,
              cancellationCutoffMinutes: saved.cancellationCutoffMinutes,
              seatHoldMinutes: saved.seatHoldMinutes,
              monthlyClassQuota: saved.monthlyClassQuota,
              lockerEnabled: saved.lockerEnabled,
              healthRetentionDays: saved.healthRetentionDays ?? current.healthRetentionDays,
              minWithdrawalIdr: saved.minWithdrawalIdr ?? current.minWithdrawalIdr,
            }
          : current,
      )
      await loadSessions()
      show('Aturan studio tersimpan di backend.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  async function saveGateway(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    try {
      await api('/admin/payment-settings', {
        method: 'PUT',
        body: {
          merchantId: gatewayForm.merchantId.trim(),
          clientKey: gatewayForm.clientKey.trim(),
          serverKey: gatewayForm.serverKey.trim(),
          ...(gatewayForm.signatureKey.trim()
            ? { signatureKey: gatewayForm.signatureKey.trim() }
            : {}),
        },
      })
      setGatewayForm({ merchantId: '', clientKey: '', serverKey: '', signatureKey: '' })
      setPaymentSettings(await api<PaymentSettings>('/admin/payment-settings'))
      show('Kredensial Midtrans tersimpan terenkripsi di backend.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {adminTab === 'sessions' && actor?.role === 'superadmin' ? (
        <SuperadminOverview timezone={timezone} go={go} />
      ) : (
        <AdminSummary
          actor={actor}
          adminTab={adminTab}
          summary={summary}
          timezone={timezone}
          busy={busy}
          go={go}
          cancelStudioSession={cancelStudioSession}
        />
      )}
      <AdminPolicy
        adminTab={adminTab}
        policy={policy}
        loading={policyLoading}
        onRetry={() => void loadPolicy()}
        setPolicy={setPolicy}
        busy={busy}
        savePolicy={savePolicy}
      />
      <AdminPaymentSettings
        adminTab={adminTab}
        paymentSettings={paymentSettings}
        gatewayForm={gatewayForm}
        setGatewayForm={setGatewayForm}
        busy={busy}
        setBusy={setBusy}
        saveGateway={saveGateway}
        show={show}
      />
      <Suspense fallback={<p className="live-note">Memuat modul admin...</p>}>
        {adminTab === 'attendance' && <AdminAttendancePanel timezone={timezone} show={show} />}
        {adminTab === 'manage' && (
          <AdminSessionsPanel
            timezone={timezone}
            show={show}
            onChanged={() => {
              void loadSummary()
              void loadSessions()
            }}
          />
        )}
        {adminTab === 'classes' && (
          <AdminClassTypesPanel
            show={show}
            onChanged={() => {
              void loadSessions()
            }}
          />
        )}
        {adminTab === 'packages' && (
          <AdminPackagesPanel
            actor={actor}
            show={show}
            onChanged={() => {
              void Promise.all([api<Packages>('/public/packages'), api<SiteDocument>('/public/site')])
                .then(([nextPackages, nextSite]) => {
                  setPackages(nextPackages)
                  setSite(nextSite)
                })
                .catch((error) => show(errorMessage(error)))
            }}
          />
        )}
        {adminTab === 'rules' && (
          <AdminRulesPanel
            timezone={timezone}
            show={show}
            onChanged={() => {
              void loadSummary()
              void loadSessions()
            }}
          />
        )}
        {adminTab === 'accounts' && <AdminAccountsPanel actor={actor} show={show} />}
        {adminTab === 'finance' && <AdminFinancePanel actor={actor} timezone={timezone} show={show} />}
        {adminTab === 'events' && <EventsManagement timezone={timezone} show={show} />}
        {adminTab === 'lockers' && <AdminLockersPanel show={show} />}
        {adminTab === 'legal' && actor?.role === 'superadmin' && (
          <AdminLegalPanel timezone={timezone} show={show} />
        )}
        {adminTab === 'content' && (
          <SiteEditor
            show={show}
            onChanged={() => {
              void Promise.all([api<Studio>('/public/studio'), api<SiteDocument>('/public/site')])
                .then(([nextStudio, nextSite]) => {
                  setStudio(nextStudio)
                  setSite(nextSite)
                })
                .catch((error) => show(errorMessage(error)))
            }}
          />
        )}
      </Suspense>
    </>
  )
}
