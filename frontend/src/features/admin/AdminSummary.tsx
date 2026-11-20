import { useEffect, useState } from 'react'
import { LockKeyhole, QrCode, Tent } from 'lucide-react'
import { api, type Actor, type AdminSession, type ExecutiveMetricsResponse } from '../../shared/api'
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

export function AdminSummary({
  actor,
  adminTab,
  summary,
  timezone,
  busy,
  go,
  cancelStudioSession,
}: Props) {
  const [finMetrics, setFinMetrics] = useState<ExecutiveMetricsResponse | null>(null)
  const perms = actor?.permissions ?? []
  const isSuper = actor?.role === 'superadmin'
  const isLegacyFinance = actor?.role === 'finance'

  const showFrontDesk = isSuper || perms.includes('front_desk') || perms.includes('lockers')
  const showClasses = isSuper || perms.includes('classes_schedule')
  const showEvents = isSuper || perms.includes('community_events')
  const showFinance =
    isSuper || isLegacyFinance || perms.includes('finance_reports') || perms.includes('finance_payouts')

  useEffect(() => {
    if (!isSuper || adminTab !== 'sessions') return
    let active = true
    void (async () => {
      try {
        const res = await api<ExecutiveMetricsResponse>('/admin/executive-metrics')
        if (active) setFinMetrics(res)
      } catch {
        // Biarkan jika gagal
      }
    })()
    return () => { active = false }
  }, [isSuper, adminTab])

  if (adminTab !== 'sessions') return null

  return (
    <div className="admin-adaptive-dashboard">
      {showFrontDesk && (
        <section className="card widget-card">
          <div className="card-head">
            <div>
              <h3>Workstation Meja Depan & Loker</h3>
              <p>Operasional penyambutan kedatangan tamu studio hari ini.</p>
            </div>
            <div className="widget-actions">
              {(isSuper || perms.includes('front_desk')) && (
                <button className="button button-primary" onClick={() => go?.('/dashboard/attendance')}>
                  <QrCode size={14} /> Scan Tiket Lobi
                </button>
              )}
              {(isSuper || perms.includes('lockers')) && (
                <button className="button button-outline" onClick={() => go?.('/dashboard/lockers')}>
                  <LockKeyhole size={14} /> Matriks Loker
                </button>
              )}
            </div>
          </div>
          <div className="metrics-grid">
            <div className="metric-card">
              <span className="metric-label">Kelas Hari Ini</span>
              <strong className="metric-value">{summary?.todayCount ?? 0}</strong>
              <span className="metric-hint">Sesi aktif berjalan</span>
            </div>
            <div className="metric-card">
              <span className="metric-label">Pelatih Bertugas</span>
              <strong className="metric-value">{summary?.coachCount ?? 0}</strong>
              <span className="metric-hint">Instruktur terdaftar</span>
            </div>
            <div className="metric-card">
              <span className="metric-label">Status Terminal</span>
              <strong className="metric-value" style={{ fontSize: '18px' }}>Siap Layani Tamu</strong>
              <span className="metric-hint positive">Waktu Makassar (WITA)</span>
            </div>
          </div>
        </section>
      )}

      {showFinance && <AdminFinanceWidget isSuper={isSuper} finMetrics={finMetrics} go={go} />}

      {showEvents && (
        <section className="card widget-card">
          <div className="card-head">
            <div>
              <h3>Event Komunitas & Outreach</h3>
              <p>Pelaksanaan kegiatan luar studio untuk akuisisi calon member baru.</p>
            </div>
            <div className="widget-actions">
              <button className="button button-outline" onClick={() => go?.('/dashboard/events')}>
                <Tent size={14} /> Kelola Event Komunitas
              </button>
            </div>
          </div>
          <div className="metrics-grid">
            <div className="metric-card">
              <span className="metric-label">Agenda Outdoor</span>
              <strong className="metric-value">Aktif</strong>
              <span className="metric-hint positive">Brosur dan registrasi publik terbuka</span>
            </div>
          </div>
        </section>
      )}

      {showClasses && (
        <AdminUpcomingSessionsWidget
          upcoming={summary?.sessions ?? []}
          timezone={timezone}
          busy={busy}
          go={go}
          onCancelSession={(id) => void cancelStudioSession(id)}
        />
      )}
    </div>
  )
}
