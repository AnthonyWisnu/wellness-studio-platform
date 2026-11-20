import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Menu } from 'lucide-react'
import type { Actor } from '../../shared/api'
import { dashboardTitle } from './navigation'
import { DashboardSidebar } from './DashboardSidebar'
import './DashboardShell.css'

const roleName: Record<string, string> = {
  superadmin: 'Superadmin Studio',
  finance: 'Staf Admin',
  admin: 'Staf Admin',
  coach: 'Pelatih',
  customer: 'Pelanggan',
}

type Props = {
  actor: Actor
  member: boolean
  section: string
  go: (path: string) => void
  logout: () => void
  studioName?: string
  studioLogoUrl?: string | null
  paymentEnvironment?: 'sandbox' | 'production'
  children: ReactNode
}

export function DashboardShell({
  actor,
  member,
  section,
  go,
  logout,
  studioName,
  studioLogoUrl,
  paymentEnvironment,
  children,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeButton = useRef<HTMLButtonElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const sidebar = useRef<HTMLElement>(null)
  const title = dashboardTitle(actor, section)
  const roleLabel = roleName[actor.role]

  const brandName = studioName?.trim() || 'Boutique Wellness Studio'
  const brandParts = brandName.split(' ')
  const brandFirst = brandParts[0].toUpperCase()
  const brandSecond = (brandParts.slice(1).join(' ') || 'WELLNESS STUDIO').toUpperCase()

  useEffect(() => {
    if (!menuOpen) return
    closeButton.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        menuButton.current?.focus()
      }
      if (event.key === 'Tab') {
        const focusable = sidebar.current?.querySelectorAll<HTMLElement>('a, button:not([disabled])')
        if (!focusable?.length) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  function navigate(path: string) {
    setMenuOpen(false)
    go(path)
  }

  return (
    <div className="dashboard-app">
      {menuOpen && (
        <button className="dashboard-scrim" aria-label="Tutup menu navigasi" onClick={() => setMenuOpen(false)} />
      )}
      <DashboardSidebar
        sidebarRef={sidebar}
        closeButtonRef={closeButton}
        actor={actor}
        roleLabel={roleLabel}
        member={member}
        section={section}
        menuOpen={menuOpen}
        brandFirst={brandFirst}
        brandSecond={brandSecond}
        studioLogoUrl={studioLogoUrl}
        onCloseMenu={() => {
          setMenuOpen(false)
          menuButton.current?.focus()
        }}
        onNavigate={navigate}
        onLogout={() => void logout()}
      />
      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <button
            ref={menuButton}
            className="dashboard-menu-button"
            aria-label="Buka menu dashboard"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={22} />
          </button>
          <div className="dashboard-topbar-title">
            <span>{roleLabel}</span>
            <strong>{title}</strong>
          </div>
          {paymentEnvironment === 'sandbox' && <span className="dashboard-sandbox-badge">MODE SANDBOX</span>}
        </header>
        <main className="dashboard-content" id="main-content">
          {children}
        </main>
      </div>
    </div>
  )
}
