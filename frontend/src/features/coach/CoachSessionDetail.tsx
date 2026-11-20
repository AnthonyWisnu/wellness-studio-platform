import { AlertTriangle, ArrowLeft, CalendarDays, Clock, ShieldCheck, UserCheck, UsersRound } from 'lucide-react'
import type { CoachParticipants, CoachSession } from '../../shared/api'
import { formatDate, localDateTime } from '../../shared/format'
import { CoachParticipantRow } from './CoachParticipantRow'

type Props = {
  session: CoachSession
  details: CoachParticipants | null
  timezone: string
  canMark: boolean
  busy: boolean
  onBack: () => void
  onMark: (customerId: string, present: boolean) => void
  onMarkAllPresent: () => void
}

export function CoachSessionDetail({
  session,
  details,
  timezone,
  canMark,
  busy,
  onBack,
  onMark,
  onMarkAllPresent,
}: Props) {
  const presentCount = details?.participants.filter((p) => p.present === true).length ?? 0
  const absentCount = details?.participants.filter((p) => p.present === false).length ?? 0
  const unrecordedCount = details?.participants.filter((p) => p.present === null).length ?? 0
  const healthAlertCount = details?.participants.filter((p) => Boolean(p.healthNote)).length ?? 0

  return (
    <div className="live-coach-detail-view">
      <div className="live-coach-back-bar">
        <button type="button" className="button button-outline" onClick={onBack}>
          <ArrowLeft size={16} /> Kembali ke Jadwal Kelas
        </button>
      </div>

      <div className="panel live-coach-detail-hero" style={{ marginBottom: '20px' }}>
        <div className="live-coach-detail-header">
          <span className="eyebrow">SESI KELAS · {session.category?.toUpperCase() || 'KELAS'}</span>
          <h2>{session.title}</h2>
          <div className="live-coach-detail-meta">
            <span>
              <CalendarDays size={14} />
              {formatDate(session.localDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
            <span>
              <Clock size={14} />
              {localDateTime(session.startsAt, timezone)}
            </span>
            <span>
              <UsersRound size={14} />
              Kapasitas: {session.capacity} murid
            </span>
          </div>
        </div>

        <div className="live-coach-detail-stats">
          <div className="live-stat-chip">
            <span className="chip-label">Total Murid</span>
            <strong className="chip-val">{details ? details.participants.length : session.participantCount}</strong>
          </div>
          <div className="live-stat-chip chip-success">
            <span className="chip-label">Hadir</span>
            <strong className="chip-val">{presentCount}</strong>
          </div>
          <div className="live-stat-chip chip-warning">
            <span className="chip-label">Belum Dicatat</span>
            <strong className="chip-val">{unrecordedCount}</strong>
          </div>
          {absentCount > 0 && (
            <div className="live-stat-chip chip-muted">
              <span className="chip-label">Tidak Hadir</span>
              <strong className="chip-val">{absentCount}</strong>
            </div>
          )}
        </div>

        {canMark && details && details.participants.length > 0 && (
          <div className="live-coach-quick-toolbar">
            <button
              type="button"
              className="button button-primary"
              disabled={busy || unrecordedCount === 0}
              onClick={onMarkAllPresent}
            >
              <UserCheck size={15} /> Tandai Semua Hadir ({unrecordedCount})
            </button>
            <span className="live-coach-period-info">
              <ShieldCheck size={14} /> Presensi dibuka sejak kelas dimulai s/d 24 jam setelah selesai
            </span>
          </div>
        )}

        {healthAlertCount > 0 && (
          <div className="live-health-summary-banner">
            <AlertTriangle size={18} />
            <div>
              <strong>Perhatian: {healthAlertCount} Peserta Memiliki Catatan Medis</strong>
              <p>Harap perhatikan kondisi kesehatan khusus sebelum memulai latihan.</p>
            </div>
          </div>
        )}
      </div>

      <div className="panel">
        <h3 style={{ margin: '0 0 16px', fontSize: '1.1rem' }}>Daftar Murid Terdaftar</h3>
        {!details ? (
          <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--muted)' }}>
            <p>Memuat daftar peserta...</p>
          </div>
        ) : details.participants.length ? (
          <div className="live-coach-participants-list">
            {details.participants.map((person) => (
              <CoachParticipantRow
                key={person.bookingId}
                person={person}
                canMark={canMark}
                busy={busy}
                onMark={onMark}
              />
            ))}
          </div>
        ) : (
          <div
            className="panel"
            style={{ background: '#f8fafc', textAlign: 'center', padding: '28px', border: '1px dashed var(--line)' }}
          >
            <p style={{ margin: 0, color: 'var(--muted)' }}>Belum ada peserta terkonfirmasi untuk sesi ini.</p>
          </div>
        )}

        {!canMark && (
          <p className="live-note" style={{ marginTop: '18px' }}>
            <ShieldCheck size={15} /> Presensi dapat diubah sejak kelas dimulai sampai 24 jam setelah selesai.
          </p>
        )}
      </div>
    </div>
  )
}
