import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { errorMessage } from '../shared/errors'
import { SitePage } from '../features/public/SitePage'
import { SiteFooter } from '../features/public/SiteFooter'
import { BookingModal } from '../features/booking/BookingModal'
import { PaymentModal } from '../features/booking/PaymentModal'
import { useCustomerData } from '../features/customer/useCustomerData'
import { useAuth } from '../features/auth/useAuth'
import { useBooking } from '../features/booking/useBooking'
import { usePaymentWatcher } from '../features/booking/usePaymentWatcher'
import { useMembershipPurchase } from '../features/customer/useMembershipPurchase'
import { SiteHeader } from './SiteHeader'
import { NotFoundPage } from './NotFoundPage'
import { usePublicCatalog } from './usePublicCatalog'
import { usePaymentReturnSync } from './usePaymentReturnSync'
import { STUDIO_PROFILE } from '../config/studio-profile'
import type { LegalDocumentKind } from '../features/public/legal-content'
import '../styles'
import '../shared/components/ModalOverlay.css'
import './LiveApp.css'
import '../features/public/StitchPublic.css'

const LegalPage = lazy(() => import('../features/public/LegalPages').then((m) => ({ default: m.LegalPage })))
const LoginPage = lazy(() => import('../features/auth/LoginPage').then((m) => ({ default: m.LoginPage })))
const ChangePasswordPage = lazy(() =>
  import('../features/auth/ChangePasswordPage').then((m) => ({ default: m.ChangePasswordPage })),
)
const ForgotPasswordPage = lazy(() =>
  import('../features/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
)
const ResetPasswordPage = lazy(() =>
  import('../features/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })),
)
const PublicEventPage = lazy(() =>
  import('../features/events/PublicEventPage').then((m) => ({ default: m.PublicEventPage })),
)
const DashboardPage = lazy(() => import('./DashboardPage').then((m) => ({ default: m.DashboardPage })))

function legalKindForPath(path: string): LegalDocumentKind | null {
  if (path === '/kebijakan-privasi') return 'privacy'
  if (path === '/syarat-ketentuan') return 'terms'
  if (path === '/kebijakan-cookie') return 'cookies'
  if (path === '/persetujuan-kesehatan') return 'health'
  return null
}

function pageTitleForRoute(path: string, studioName: string): string {
  if (path === '/') return `${studioName} · Pilates & Yoga`
  if (path === '/jadwal') return `Jadwal Kelas · ${studioName}`
  if (path === '/membership') return `Paket Membership · ${studioName}`
  if (path === '/kontak') return `Kontak & Lokasi · ${studioName}`
  if (path === '/masuk') return `Masuk · ${studioName}`
  if (path === '/lupa-sandi') return `Lupa Kata Sandi · ${studioName}`
  if (path === '/reset-sandi') return `Atur Ulang Kata Sandi · ${studioName}`
  if (path === '/ganti-sandi') return `Ganti Kata Sandi · ${studioName}`
  if (path === '/kebijakan-privasi') return `Kebijakan Privasi · ${studioName}`
  if (path === '/syarat-ketentuan') return `Syarat & Ketentuan · ${studioName}`
  if (path === '/kebijakan-cookie') return `Kebijakan Cookie · ${studioName}`
  if (path === '/persetujuan-kesehatan') return `Persetujuan Data Kesehatan · ${studioName}`
  if (path.startsWith('/dashboard')) return `Dashboard · ${studioName}`
  if (path.startsWith('/events/') || path.startsWith('/event/')) return `Event Komunitas · ${studioName}`
  return studioName
}

function localToday(timezone: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

export default function LiveApp() {
  const [path, setPath] = useState(window.location.pathname)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [category, setCategory] = useState('Semua')

  const go = useCallback((next: string) => {
    const target = new URL(next, window.location.origin)
    if (target.origin !== window.location.origin) return
    if (new URLSearchParams(window.location.search).has('preview')) target.searchParams.set('preview', '1')
    window.history.pushState({}, '', target.pathname + target.search + target.hash)
    setPath(target.pathname)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const show = useCallback((text: string) => setNotice(text), [])
  const catalog = usePublicCatalog(show)
  const { membership, purchases, bookings, payments, balance, loadCustomer, resetCustomer } = useCustomerData()
  const auth = useAuth({ go, show, setBusy, resetCustomer })

  const timezone = catalog.studio?.timezone ?? 'Asia/Makassar'
  const seatHoldMinutes = catalog.studio?.seatHoldMinutes ?? 15
  const today = localToday(timezone)
  const member = Boolean(
    auth.actor?.role === 'customer' &&
      membership?.ranges.some((range) => range.starts_on <= today && range.ends_on >= today),
  )
  const quota = membership?.quota.find((row) => row.month === today.slice(0, 7))
  const visibleSessions = useMemo(
    () => catalog.sessions.filter((row) => category === 'Semua' || row.category === category),
    [catalog.sessions, category],
  )

  const booking = useBooking({
    actor: auth.actor,
    seatHoldMinutes,
    go,
    show,
    setBusy,
    loadSessions: catalog.loadSessions,
    loadCustomer,
  })
  const { buyPackage, refreshPackage, cancelPendingPackage } = useMembershipPurchase({
    actor: auth.actor,
    go,
    show,
    setBusy,
    loadCustomer,
    loadSessions: catalog.loadSessions,
    setPaymentLink: booking.setPaymentLink,
  })
  const { refreshing: paymentRefreshing, manualRefresh: handleManualPaymentRefresh } = usePaymentWatcher({
    activePayment: booking.activePayment,
    setActivePayment: booking.setActivePayment,
    onSuccess: async () => {
      await Promise.all([loadCustomer(), catalog.loadSessions()])
    },
    show,
  })

  usePaymentReturnSync({
    seatHoldMinutes,
    setActivePayment: booking.setActivePayment,
    loadCustomer,
    loadSessions: catalog.loadSessions,
    show,
  })

  const { setActivePayment } = booking
  const { loadSessions } = catalog

  useEffect(() => {
    if (!path.startsWith('/dashboard')) setActivePayment(null)
  }, [path, setActivePayment])

  useEffect(() => {
    const pop = () => setPath(window.location.pathname)
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 5500)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    void loadSessions().catch((error) => show(errorMessage(error)))
  }, [auth.actor, loadSessions, show])

  useEffect(() => {
    if (!auth.actor || auth.mustChangePassword) return
    if (auth.actor.role === 'customer') void loadCustomer().catch((error) => show(errorMessage(error)))
  }, [auth.actor, auth.mustChangePassword, loadCustomer, show])

  const brand = catalog.site?.profile.name || catalog.studio?.name || STUDIO_PROFILE.brandName
  const primaryName = brand.split(' ')[0].toUpperCase()
  const isPublicPage = path === '/' || path === '/jadwal' || path === '/membership' || path === '/kontak'
  const legalKind = legalKindForPath(path)
  const isLegalPage = legalKind !== null
  const isEventPage = path.startsWith('/events/') || path.startsWith('/event/')
  const isDashboardPage = path === '/dashboard' || path.startsWith('/dashboard/')
  const isKnownRoute =
    isPublicPage ||
    isLegalPage ||
    path === '/masuk' ||
    path === '/lupa-sandi' ||
    path === '/reset-sandi' ||
    path === '/ganti-sandi' ||
    isEventPage ||
    isDashboardPage

  useEffect(() => {
    document.title = pageTitleForRoute(path, brand)
  }, [path, brand])

  return (
    <>
      {!path.startsWith('/dashboard') && (
        <SiteHeader studio={catalog.studio} primaryName={primaryName} path={path} actor={auth.actor} go={go} />
      )}
      {new URLSearchParams(window.location.search).has('preview') && (
        <div className="site-preview-banner">
          PRATINJAU DRAF · hanya admin yang dapat melihat halaman ini
        </div>
      )}
      {catalog.site && isPublicPage && (
        <SitePage
          ctx={{
            page:
              path === '/' ? 'home' : path === '/jadwal' ? 'schedule' : path === '/membership' ? 'membership' : 'contact',
            site: catalog.site,
            sessions: catalog.sessions,
            visibleSessions,
            packages: catalog.packages,
            classTypes: catalog.classTypes,
            timezone,
            category,
            setCategory,
            member,
            guestDays: catalog.studio?.guestScheduleDays ?? 7,
            memberDays: catalog.studio?.memberScheduleDays ?? 30,
            busy,
            sessionsStatus: catalog.sessionsStatus,
            packagesStatus: catalog.packagesStatus,
            retrySessions: () => { void catalog.loadSessions().catch((error) => show(errorMessage(error))) },
            retryPackages: () => { void catalog.loadPackages().catch((error) => show(errorMessage(error))) },
            go,
            openBooking: booking.openBooking,
            buyPackage,
          }}
        />
      )}
      {!catalog.site && catalog.siteStatus !== 'ready' && isPublicPage && (
        <main className="shell wellness-public-state" role={catalog.siteStatus === 'error' ? 'alert' : 'status'}>
          <h1>{catalog.siteStatus === 'loading' ? 'Memuat situs studio...' : 'Konten situs belum dapat dimuat'}</h1>
          {catalog.siteStatus === 'error' && (
            <button className="button button-primary" onClick={() => window.location.reload()}>
              Coba lagi
            </button>
          )}
        </main>
      )}
      <Suspense fallback={<main className="shell wellness-public-state"><p>Memuat halaman...</p></main>}>
        {path === '/masuk' && (
          <LoginPage
            authMode={auth.authMode}
            setAuthMode={auth.setAuthMode}
            busy={busy}
            authenticate={auth.authenticate}
            go={go}
            cancellationCutoffMinutes={catalog.studio?.cancellationCutoffMinutes}
          />
        )}
        {path === '/lupa-sandi' && <ForgotPasswordPage go={go} show={show} />}
        {path === '/reset-sandi' && <ResetPasswordPage go={go} show={show} />}
        {legalKind && (
          <LegalPage
            kind={legalKind}
            studioName={brand}
            studioAddress={catalog.site?.profile.address || catalog.studio?.address}
            contactEmail={catalog.site?.contact.email}
            studio={catalog.studio}
            go={go}
          />
        )}
        {path === '/ganti-sandi' && (
          <ChangePasswordPage onCompleted={auth.completeForcedPasswordChange} show={show} />
        )}
        {isEventPage && (
          <PublicEventPage
            slug={path.replace(/^\/(events|event)\//, '').split('?')[0]}
            go={go}
            show={show}
            actor={auth.actor}
            authReady={auth.authReady}
            timezone={timezone}
            seatHoldMinutes={catalog.studio?.seatHoldMinutes}
            eventBookingCutoffMinutes={catalog.studio?.eventBookingCutoffMinutes}
          />
        )}
        {isDashboardPage && (
          <DashboardPage
            reloadCustomer={loadCustomer}
            authReady={auth.authReady}
            path={path}
            actor={auth.actor}
            mustChangePassword={auth.mustChangePassword}
            member={member}
            quota={quota}
            balance={balance}
            bookings={bookings}
            payments={payments}
            purchases={purchases}
            timezone={timezone}
            studioHealthRetentionDays={catalog.studio?.healthRetentionDays}
            studioMinWithdrawalIdr={catalog.studio?.minWithdrawalIdr}
            busy={busy}
            go={go}
            logout={auth.logout}
            paymentAction={booking.paymentAction}
            cancelBooking={booking.cancelBooking}
            setPaymentLink={booking.setPaymentLink}
            refreshPackage={refreshPackage}
            cancelPackage={cancelPendingPackage}
            show={show}
            setActor={auth.setActor}
            loadSessions={catalog.loadSessions}
            setPackages={catalog.setPackages}
            setStudio={catalog.setStudio}
            setSite={catalog.setSite}
            studioName={brand}
            studioLogoUrl={catalog.studio?.logoUrl ?? null}
            paymentEnvironment={catalog.studio?.paymentEnvironment}
            onAccountDeleted={() => {
              auth.setActor(null)
              resetCustomer()
              go('/')
            }}
          />
        )}
      </Suspense>
      {!isKnownRoute && <NotFoundPage go={go} />}
      {booking.activePayment && (
        <PaymentModal
          payment={booking.activePayment}
          onClose={() => booking.setActivePayment(null)}
          onManualRefresh={handleManualPaymentRefresh}
          refreshing={paymentRefreshing}
        />
      )}
      {booking.selected && (
        <BookingModal
          selected={booking.selected}
          setSelected={booking.setSelected}
          options={booking.options}
          choice={booking.choice}
          setChoice={booking.setChoice}
          useBalance={booking.useBalance}
          setUseBalance={booking.setUseBalance}
          busy={busy}
          createBooking={booking.createBooking}
          timezone={timezone}
        />
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
          <button onClick={() => setNotice('')} aria-label="Tutup pesan">
            <X size={15} />
          </button>
        </div>
      )}
      {catalog.site && (isPublicPage || isLegalPage) && <SiteFooter site={catalog.site} go={go} />}
    </>
  )
}
