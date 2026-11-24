import { useEffect, useState, type MouseEvent, type RefObject } from 'react'
import { ArrowLeft, LogOut, X } from 'lucide-react'
import type { Actor } from '../../shared/api'
import { StudioPicture } from '../../shared/components/StudioPicture'
import { getDashboardNavigation } from './navigation'
import { SidebarIcon } from './SidebarIcons'

type Props = {
  sidebarRef: RefObject<HTMLElement | null>
  closeButtonRef: RefObject<HTMLButtonElement | null>
  actor: Actor
  roleLabel: string
  member: boolean
  section: string
  menuOpen: boolean
  brandFirst: string
  brandSecond: string
  studioLogoUrl?: string | null
  onCloseMenu: () => void
  onNavigate: (path: string) => void
  onLogout: () => void
}

function isPlainLeftClick(event: MouseEvent<HTMLAnchorElement>) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}

export function DashboardSidebar({
  sidebarRef,
  closeButtonRef,
  actor,
  roleLabel,
  member,
  section,
  menuOpen,
  brandFirst,
  brandSecond,
  studioLogoUrl,
  onCloseMenu,
  onNavigate,
  onLogout,
}: Props) {
  const [avatarFailed, setAvatarFailed] = useState(false)

  useEffect(() => {
    setAvatarFailed(false)
  }, [actor.avatarUrl])

  return (
    <aside ref={sidebarRef} className={`dashboard-sidebar${menuOpen ? ' is-open' : ''}`}>
      <div className="dashboard-brand">
        <StudioPicture src={studioLogoUrl ?? '/images/wellness-mark.png'} alt="" />
        <span>
          <strong>{brandFirst}</strong>
          <small>{brandSecond}</small>
        </span>
        <button ref={closeButtonRef} className="dashboard-close" aria-label="Tutup menu" onClick={onCloseMenu}>
          <X size={20} />
        </button>
      </div>

      <div className="dashboard-sidebar-scroll">
        <div className="dashboard-workspace-label">RUANG {roleLabel.toUpperCase()}</div>
        <nav className="dashboard-nav" aria-label="Navigasi dashboard">
          {getDashboardNavigation(actor).map((group) => (
            <div className="dashboard-nav-group" key={group.label}>
              <span className="dashboard-nav-heading">{group.label}</span>
              {group.items.map((item) => (
                <a
                  key={item.id}
                  href={`/dashboard/${item.id}`}
                  aria-current={section === item.id ? 'page' : undefined}
                  className={`dashboard-nav-link${section === item.id ? ' is-active' : ''}`}
                  onClick={(event) => {
                    if (!isPlainLeftClick(event)) return
                    event.preventDefault()
                    onNavigate(`/dashboard/${item.id}`)
                  }}
                >
                  <SidebarIcon id={item.id} size={17} />
                  <span>{item.label}</span>
                </a>
              ))}
            </div>
          ))}
        </nav>
      </div>

      <div className="dashboard-sidebar-bottom">
        <a
          href="/"
          className="dashboard-site-link"
          onClick={(event) => {
            if (!isPlainLeftClick(event)) return
            event.preventDefault()
            onNavigate('/')
          }}
        >
          <ArrowLeft size={17} /> Lihat situs publik
        </a>
        <div className="dashboard-account">
          <span className="dashboard-avatar" aria-hidden="true">
            {actor.avatarUrl && !avatarFailed ? (
              <img src={actor.avatarUrl} alt="" onError={() => setAvatarFailed(true)} />
            ) : (
              actor.fullName.charAt(0).toUpperCase()
            )}
          </span>
          <span className="dashboard-account-text">
            <strong>{actor.fullName}</strong>
            <small>{member ? 'Member aktif' : roleLabel}</small>
          </span>
          <button aria-label="Keluar" title="Keluar" onClick={onLogout}>
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </aside>
  )
}
