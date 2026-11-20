import { useEffect, useState } from 'react'
import { LockKeyhole, Menu, X } from 'lucide-react'
import type { Actor, Studio } from '../shared/api'
import { StudioPicture } from '../shared/components/StudioPicture'

type Props = {
  studio: Studio | null
  primaryName: string
  path: string
  actor: Actor | null
  go: (path: string) => void
}
export function SiteHeader({ studio, primaryName, path, actor, go }: Props) {
  const [menu, setMenu] = useState(false)
  const [scrolled, setScrolled] = useState(() =>
    typeof window !== 'undefined' ? window.scrollY > 12 : false,
  )
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  const publicPage = ['/', '/jadwal', '/membership', '/kontak'].includes(path)
  const brandSuffix = studio?.name.split(' ').slice(1).join(' ') || 'Studio'
  const navigate = (next: string) => {
    setMenu(false)
    go(next)
  }
  return (
    <header
      className={`site-header${publicPage ? ' wellness-public-header' : ''}${scrolled ? ' is-scrolled' : ''}`}
    >
      <div className="shell header-inner">
        <button
          className="wordmark"
          onClick={() => navigate('/')}
          aria-label={`Beranda ${studio?.name ?? primaryName}`}
        >
          {studio && (
            <StudioPicture
              className="wordmark-logo"
              src={studio.logoUrl ?? '/images/wellness-mark.png'}
              alt=""
            />
          )}
          <span>{primaryName}</span>
          <small>{brandSuffix}</small>
        </button>
        <nav className="nav-pill" aria-label="Navigasi utama">
          {[
            ['/', 'Beranda'],
            ['/jadwal', 'Jadwal'],
            ['/membership', 'Membership'],
            ['/kontak', 'Kontak'],
          ].map(([url, label]) => (
            <button
              key={url}
              className={path === url ? 'active' : ''}
              onClick={() => navigate(url)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="header-actions">
          <button
            className="button button-primary header-login"
            onClick={() => navigate(actor ? '/dashboard' : '/masuk')}
          >
            {actor ? 'Dashboard' : (
              <>
                <LockKeyhole size={15} /> Masuk
              </>
            )}
          </button>
          <button
            className="mobile-menu-button"
            onClick={() => setMenu(!menu)}
            aria-label="Buka menu"
          >
            {menu ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      {menu && (
        <nav className="mobile-nav">
          <button onClick={() => navigate('/')}>Beranda</button>
          <button onClick={() => navigate('/jadwal')}>Jadwal</button>
          <button onClick={() => navigate('/membership')}>Membership</button>
          <button onClick={() => navigate('/kontak')}>Kontak</button>
          <button onClick={() => navigate(actor ? '/dashboard' : '/masuk')}>
            {actor ? 'Dashboard' : 'Masuk'}
          </button>
        </nav>
      )}
    </header>
  )
}
