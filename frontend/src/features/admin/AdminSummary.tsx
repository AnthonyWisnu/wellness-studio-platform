import { FileEdit, LockKeyhole, QrCode, Settings2, Tent, Users } from 'lucide-react'
import type { Actor, AdminSession } from '../../shared/api'
import type { AdminTab } from './admin-types'
import { AdminFinanceWidget } from './summary/AdminFinanceWidget'
import { AdminUpcomingSessionsWidget } from './summary/AdminUpcomingSessionsWidget'

type Props = {
  actor?: Actor
  adminTab: AdminTab
  summary: {
    upcomingCount: number
    todayCount: number
    coachCount: number
    sessions: AdminSession[]
  } | null
  timezone: string
  busy: boolean
  go?: (path: string) => void
  cancelStudioSession: (id: string) => void
}

function formatTimezoneLabel(tz: string): string {
  if (tz === 'Asia/Makassar') return 'WITA (Asia/Makassar)'
  if (tz === 'Asia/Jakarta') return 'WIB (Asia/Jakarta)'
  if (tz === 'Asia/Jayapura') return 'WIT (Asia/Jayapura)'
  return tz
}

export function AdminSummary({
  actor,
  adminTab,
  summary,
  timezone,
  busy,
  go,
  cancelStudioSession,
}: Props) {
  if (adminTab !== 'sessions') return null

  const perms = actor?.permissions ?? []
  const isSuper = actor?.role === 'superadmin'
  const isLegacyFinance = actor?.role === 'finance'

  const canFrontDesk = isSuper || perms.includes('front_desk')
  const canLockers = isSuper || perms.includes('lockers')
  const showFrontDesk = canFrontDesk || canLockers
  const showClasses = isSuper || perms.includes('classes_schedule')
  const showEvents = isSuper || perms.includes('community_events')
  const canFinanceReports = isSuper || isLegacyFinance || perms.includes('finance_reports')
  const canFinancePayouts = isSuper || isLegacyFinance || perms.includes('finance_payouts')
  const showFinance = canFinanceReports || canFinancePayouts

  const shortcuts: Array<{ label: string; desc: string; path: string; icon: typeof Settings2 }> = []
  if (isSuper || perms.includes('studio_policy')) {
    shortcuts.push({
      label: 'Aturan Studio',
      desc: 'Kelola jendela jadwal, batas booking, kuota, dan fitur loker.',
      path: '/dashboard/policy',
      icon: Settings2,
    })
  }
  if (isSuper || perms.includes('studio_content')) {
    shortcuts.push({
      label: 'Konten Publik',
      desc: 'Atur profil studio, halaman publik, galeri, dan pustaka gambar.',
      path: '/dashboard/content',
      icon: FileEdit,
    })
  }
  if (isSuper || perms.includes('staff_management')) {
    shortcuts.push({
      label: 'Manajemen Akun',
      desc: 'Kelola akun staf, pelatihan, hak akses modular, dan reset sandi.',
      path: '/dashboard/accounts',
      icon: Users,
    })
  }

  const hasAnyOperationalWidget = showFrontDesk || showFinance || showEvents || showClasses

  return (
    <div className="admin-adaptive-dashboard">
      {showFrontDesk && (
        <section className="card widget-card">
          <div className="card-head">
            <div>
              <h3>Meja Depan & Loker</h3>
              <p>Operasional penyambutan kedatangan peserta studio hari ini.</p>
            </div>
            <div className="widget-actions">
              {canFrontDesk && (
                <button type="button" className="button button-primary" onClick={() => go?.('/dashboard/attendance')}>
                  <QrCode size={15} aria-hidden="true" /> Verifikasi Tiket
                </button>
              )}
              {canLockers && (
                <button type="button" className="button button-outline" onClick={() => go?.('/dashboard/lockers')}>
                  <LockKeyhole size={15} aria-hidden="true" /> Kelola Loker
                </button>
              )}
            </div>
          </div>
          <div className="metrics-grid">
            <div className="metric-card">
              <span className="metric-label">Kelas Hari Ini</span>
              <strong className="metric-value">{summary?.todayCount ?? 0}</strong>
              <span className="metric-hint">Sesi aktif terjadwal</span>
            </div>
            <div className="metric-card">
              <span className="metric-label">Pelatih Bertugas</span>
              <strong className="metric-value">{summary?.coachCount ?? 0}</strong>
              <span className="metric-hint">Instruktur terjadwal</span>
            </div>
            <div className="metric-card">
              <span className="metric-label">Zona Waktu Studio</span>
              <strong className="metric-value" style={{ fontSize: '17px' }}>Siap Melayani</strong>
              <span className="metric-hint positive">{formatTimezoneLabel(timezone)}</span>
            </div>
          </div>
        </section>
      )}

      {showFinance && (
        <AdminFinanceWidget
          canReports={canFinanceReports}
          canPayouts={canFinancePayouts}
          go={go}
        />
      )}

      {showEvents && (
        <section className="card widget-card">
          <div className="card-head">
            <div>
              <h3>Event Komunitas</h3>
              <p>Kelola agenda kegiatan luar studio, brosur QR, dan roster peserta.</p>
            </div>
            <div className="widget-actions">
              <button type="button" className="button button-outline" onClick={() => go?.('/dashboard/events')}>
                <Tent size={15} aria-hidden="true" /> Kelola Event
              </button>
            </div>
          </div>
        </section>
      )}

      {showClasses && (
        <AdminUpcomingSessionsWidget
          upcoming={summary?.sessions ?? []}
          timezone={timezone}
          canFrontDesk={canFrontDesk}
          busy={busy}
          go={go}
          onCancelSession={(id) => void cancelStudioSession(id)}
        />
      )}

      {shortcuts.length > 0 && (
        <section className="card widget-card">
          <div className="card-head">
            <div>
              <h3>{hasAnyOperationalWidget ? 'Modul Administrasi & Pengaturan' : 'Ruang Kerja Anda'}</h3>
              <p>Akses cepat menuju modul yang ditetapkan pada hak akses akun Anda.</p>
            </div>
          </div>
          <div className="metrics-grid">
            {shortcuts.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.path}
                  type="button"
                  className="metric-card admin-shortcut-card"
                  onClick={() => go?.(item.path)}
                >
                  <span className="metric-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Icon size={15} aria-hidden="true" /> {item.label}
                  </span>
                  <span className="metric-hint">{item.desc}</span>
                </button>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
