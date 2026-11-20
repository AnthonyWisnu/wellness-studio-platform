import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import type { CoachParticipants } from '../../shared/api'

type Participant = CoachParticipants['participants'][number]

type Props = {
  person: Participant
  canMark: boolean
  busy: boolean
  onMark: (customerId: string, present: boolean) => void
}

export function CoachParticipantRow({ person, canMark, busy, onMark }: Props) {
  const statusClass =
    person.present === null ? 'pending' : person.present ? 'present' : 'absent'
  const statusLabel =
    person.present === null ? 'Belum dicatat' : person.present ? 'Hadir' : 'Tidak hadir'

  return (
    <div className="live-coach-person">
      <div className="live-coach-person-info">
        <div className="live-coach-avatar">
          {person.avatarUrl ? (
            <img
              src={person.avatarUrl}
              alt={person.fullName}
              style={{ width: '100%', height: '100%', borderRadius: 0, objectFit: 'cover' }}
            />
          ) : (
            person.fullName.trim().slice(0, 2).toUpperCase()
          )}
        </div>
        <div className="live-coach-person-details">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <strong className="live-coach-person-name">{person.fullName}</strong>
            {person.lobbyCheckedIn && (
              <span
                className="tag tag-green"
                style={{
                  fontSize: '11px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '2px 8px',
                }}
              >
                <CheckCircle2 size={12} /> Tiba di Lobi
              </span>
            )}
          </div>
          {person.healthNote && (
            <div className="live-health-note">
              <div className="live-health-note-header">
                <AlertTriangle size={13} />
                <span className="live-health-note-label">Catatan Kesehatan</span>
                <span className="live-health-note-source">
                  {person.healthSource === 'snapshot' ? 'saat kelas berlangsung' : 'terkini'}
                </span>
              </div>
              <p className="live-health-note-text">{person.healthNote}</p>
            </div>
          )}
        </div>
      </div>

      <div className="live-attendance-actions">
        <span className={`live-attendance-status ${statusClass}`}>{statusLabel}</span>
        <button
          className={`button ${person.present === true ? 'button-primary' : 'button-outline'}`}
          disabled={!canMark || busy}
          onClick={() => onMark(person.customerId, true)}
        >
          Hadir
        </button>
        <button
          className={`button ${person.present === false ? 'button-danger' : 'button-text'}`}
          disabled={!canMark || busy}
          onClick={() => onMark(person.customerId, false)}
        >
          Tidak hadir
        </button>
      </div>
    </div>
  )
}
