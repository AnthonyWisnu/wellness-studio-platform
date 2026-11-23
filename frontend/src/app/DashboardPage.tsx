import { lazy, Suspense, useEffect, type Dispatch, type SetStateAction } from 'react'
import { ArrowRight, UserRound } from 'lucide-react'
import type {
  Actor,
  Booking,
  Membership,
  PackagePurchase,
  Packages,
  Payment,
  SiteDocument,
  Studio,
} from '../shared/api'
import { DashboardShell } from '../features/dashboard/DashboardShell'
import { dashboardTitle, resolveDashboardSection } from '../features/dashboard/navigation'
import type { AdminTab } from '../features/admin/admin-types'
import type { ActivePayment } from '../features/booking/usePaymentWatcher'

const CustomerDashboard = lazy(() =>
  import('../features/customer/Dashboard').then((m) => ({ default: m.CustomerDashboard })),
)
const AdminDashboard = lazy(() =>
  import('../features/admin/Dashboard').then((m) => ({ default: m.AdminDashboard })),
)
const CoachDashboard = lazy(() =>
  import('../features/coach/Dashboard').then((m) => ({ default: m.CoachDashboard })),
)
const StaffProfilePanel = lazy(() =>
  import('../shared/components/StaffProfilePanel').then((m) => ({ default: m.StaffProfilePanel })),
)

type Props = {
  reloadCustomer: () => Promise<void>
  authReady: boolean
  path: string
  actor: Actor | null
  mustChangePassword: boolean
  member: boolean
  quota: Membership['quota'][number] | undefined
  balance: number
  bookings: Booking[]
  payments: Payment[]
  purchases: PackagePurchase[]
  timezone: string
  studioHealthRetentionDays?: number
  studioMinWithdrawalIdr?: number
  busy: boolean
  go: (path: string) => void
  logout: () => void
  paymentAction: (id: string, refresh: boolean) => void
  cancelBooking: (id: string) => void
  setPaymentLink: (payment: ActivePayment | string | null) => void
  refreshPackage: (id: string) => void
  cancelPackage: (id: string) => void
  show: (message: string) => void
  setActor: Dispatch<SetStateAction<Actor | null>>
  loadSessions: () => Promise<void>
  setPackages: Dispatch<SetStateAction<Packages | null>>
  setStudio: Dispatch<SetStateAction<Studio | null>>
  setSite: Dispatch<SetStateAction<SiteDocument | null>>
  studioName?: string
  studioLogoUrl?: string | null
  paymentEnvironment?: 'sandbox' | 'production'
  onAccountDeleted: () => void
}

function workspaceLabel(role: Actor['role'], member: boolean) {
  if (role === 'superadmin') return 'SUPERADMIN'
  if (role === 'finance' || role === 'admin') return 'STAF ADMIN'
  if (role === 'coach') return 'PELATIH'
  return member ? 'MEMBER' : 'PELANGGAN'
}

export function DashboardPage(props: Props) {
  const { actor, authReady, path, mustChangePassword, member, go } = props
  const section = actor ? resolveDashboardSection(actor, path) : 'overview'

  useEffect(() => {
    if (actor && path !== `/dashboard/${section}`) go(`/dashboard/${section}`)
  }, [actor, path, section, go])

  if (actor && authReady && !mustChangePassword) {
    return (
      <DashboardShell
        actor={actor}
        member={member}
        section={section}
        go={go}
        logout={props.logout}
        studioName={props.studioName}
        studioLogoUrl={props.studioLogoUrl}
        paymentEnvironment={props.paymentEnvironment}
      >
        <div className="dashboard-page-head">
          <div>
            <span className="eyebrow">RUANG {workspaceLabel(actor.role, member)}</span>
            <h1>{dashboardTitle(actor, section)}</h1>
            <p>Selamat datang, {actor.fullName.split(' ')[0]}.</p>
          </div>
        </div>
        <Suspense fallback={<p className="live-note">Memuat ruang kerja...</p>}>
          {actor.role === 'customer' && (
            <CustomerDashboard
              onWalletChanged={props.reloadCustomer}
              section={section}
              actor={actor}
              member={member}
              quota={props.quota}
              balance={props.balance}
              bookings={props.bookings}
              payments={props.payments}
              purchases={props.purchases}
              timezone={props.timezone}
              studioName={props.studioName}
              healthRetentionDays={props.studioHealthRetentionDays}
              minWithdrawalIdr={props.studioMinWithdrawalIdr}
              busy={props.busy}
              go={go}
              paymentAction={props.paymentAction}
              cancelBooking={props.cancelBooking}
              setPaymentLink={props.setPaymentLink}
              refreshPackage={props.refreshPackage}
              cancelPackage={props.cancelPackage}
              show={props.show}
              onNameChanged={(fullName) =>
                props.setActor((current) => (current ? { ...current, fullName } : current))
              }
              onAvatarChanged={(avatarUrl) =>
                props.setActor((current) => (current ? { ...current, avatarUrl } : current))
              }
              onAccountDeleted={props.onAccountDeleted}
            />
          )}
          {actor.role !== 'customer' && section === 'profile' ? (
            <StaffProfilePanel
              actor={actor}
              show={props.show}
              onNameChanged={(fullName) =>
                props.setActor((current) => (current ? { ...current, fullName } : current))
              }
              onAvatarChanged={(avatarUrl) =>
                props.setActor((current) => (current ? { ...current, avatarUrl } : current))
              }
            />
          ) : (
            <>
              {(actor.role === 'admin' || actor.role === 'superadmin' || actor.role === 'finance') && (
                <AdminDashboard
                  actor={actor}
                  adminTab={section as AdminTab}
                  timezone={props.timezone}
                  show={props.show}
                  go={go}
                  loadSessions={props.loadSessions}
                  setPackages={props.setPackages}
                  setStudio={props.setStudio}
                  setSite={props.setSite}
                />
              )}
              {actor.role === 'coach' && (
                <CoachDashboard section={section} timezone={props.timezone} show={props.show} go={go} />
              )}
            </>
          )}
        </Suspense>
      </DashboardShell>
    )
  }

  return (
    <main className="page-main shell live-dashboard">
      {!authReady ? (
        <p>Memuat akun...</p>
      ) : !actor ? (
        <div className="empty-state">
          <UserRound size={30} />
          <h2>Masuk untuk membuka dashboard</h2>
          <button className="button button-primary" onClick={() => go('/masuk')}>
            Masuk <ArrowRight size={16} />
          </button>
        </div>
      ) : mustChangePassword ? (
        <div className="empty-state">
          <h2>Ganti kata sandi dahulu</h2>
          <button className="button button-primary" onClick={() => go('/ganti-sandi')}>
            Ganti kata sandi
          </button>
        </div>
      ) : null}
    </main>
  )
}
