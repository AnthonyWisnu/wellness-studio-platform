import { useRef, type ReactNode } from 'react'
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, UserRound, UsersRound } from 'lucide-react'
import type { Session, SiteSection } from '../../shared/api'
import { formatDate, levelName, localTime, money } from '../../shared/format'
import type { SiteBlockContext } from './public-types'

function shelfCoverClass(category: string) {
  const key = category.toLowerCase()
  if (key.includes('pilates')) return 'is-pilates'
  if (key.includes('mobilitas') || key.includes('mobility')) return 'is-mobility'
  if (key.includes('komunitas') || key.includes('community')) return 'is-community'
  return 'is-yoga'
}

function shelfLevelSegment(level: string) {
  return level === 'beginner' ? 'seg-blue' : level === 'intermediate_1' ? 'seg-teal' : 'seg-violet'
}

export function HomeSessionsShelf({
  section,
  ctx,
  featured,
  state,
}: {
  section: SiteSection
  ctx: SiteBlockContext
  featured: Session[]
  state: ReactNode
}) {
  const shelfRef = useRef<HTMLDivElement>(null)

  function scrollShelf(direction: -1 | 1) {
    shelfRef.current?.scrollBy({ left: direction * 340, behavior: 'smooth' })
  }

  return (
    <section className="zeira-section shell zeira-home-sessions">
      <div className="zeira-section-heading">
        <div>
          <h2>{section.title}</h2>
          {section.body && <p>{section.body}</p>}
        </div>
        <div className="zeira-home-sessions-controls">
          {featured.length > 0 && (
            <div className="zeira-shelf-arrows" aria-label="Navigasi katalog jadwal">
              <button type="button" className="zeira-shelf-nav" aria-label="Geser ke kiri" onClick={() => scrollShelf(-1)}>
                <ChevronLeft size={17} />
              </button>
              <button type="button" className="zeira-shelf-nav" aria-label="Geser ke kanan" onClick={() => scrollShelf(1)}>
                <ChevronRight size={17} />
              </button>
            </div>
          )}
          <button
            className="zeira-btn zeira-btn-primary"
            onClick={() => ctx.go(section.link?.trim() || '/jadwal')}
          >
            {section.label?.trim() || 'Lihat Jadwal'} <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {state ||
        (featured.length ? (
          <div ref={shelfRef} className="zeira-home-shelf" role="region" aria-label="Katalog sesi studio">
            {featured.slice(0, 12).map((session) => (
              <article key={session.id} className="zeira-session-card zeira-shelf-card">
                <div className={`zeira-shelf-cover ${shelfCoverClass(session.category)}`}>
                  <div className="zeira-shelf-cover-top">
                    <div className="saas-split-badge">
                      <span className="saas-split-segment seg-ink">{session.category}</span>
                      <span className={`saas-split-segment ${shelfLevelSegment(session.level)}`}>
                        {levelName(session.level)}
                      </span>
                    </div>
                    <span className="zeira-shelf-seats">
                      <UsersRound size={12} /> {session.seatsLeft > 0 ? `${session.seatsLeft} kursi` : 'Penuh'}
                    </span>
                  </div>
                  <div className="zeira-shelf-cover-time">
                    <strong>{localTime(session.startsAt, ctx.timezone)}</strong>
                    <span>
                      <CalendarDays size={13} />{' '}
                      {formatDate(session.localDate, { weekday: 'short', day: 'numeric', month: 'short' })}
                    </span>
                  </div>
                </div>
                <div className="zeira-shelf-body">
                  <h3>{session.title}</h3>
                  <span className="zeira-shelf-coach">
                    <UserRound size={14} /> {session.coachName}
                  </span>
                </div>
                <div className="zeira-shelf-foot">
                  <strong>{session.singlePriceIdr === 0 ? 'Gratis' : money(session.singlePriceIdr)}</strong>
                  <button
                    type="button"
                    className="zeira-btn zeira-btn-primary"
                    disabled={session.seatsLeft === 0}
                    onClick={() => ctx.openBooking(session)}
                  >
                    {session.seatsLeft === 0 ? 'Penuh' : 'Pesan'} <ArrowRight size={14} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="zeira-empty">
            <h3>Belum Ada Sesi Terdekat</h3>
            <p>Jadwal terbaru akan muncul di sini setelah studio menambahkannya.</p>
          </div>
        ))}
    </section>
  )
}
