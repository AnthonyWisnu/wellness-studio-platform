import { useState } from 'react'
import { AlertTriangle, Check, CheckCircle2, ChevronDown, ChevronUp, KeyRound, X } from 'lucide-react'
import type { CoachParticipants } from '../../shared/api'

type Participant = CoachParticipants['participants'][number]

type Props = {
  person: Participant
  canMark: boolean
  busy: boolean
  onMark: (customerId: string, present: boolean) => void
}

export function CoachParticipantRow({ person, canMark, busy, onMark }: Props) {
  const [healthOpen, setHealthOpen] = useState(false)

  const statusTone =
    person.present === null ? 'is-pending' : person.present ? 'is-present' : 'is-absent'
  const statusLabel =
    person.present === null ? 'Belum dicatat' : person.present ? 'Hadir' : 'Tidak hadir'

  return (
    <article className={`coach-person-card ${statusTone}`}>
      <div className="coach-person-main">
        <div className="coach-person-avatar" aria-hidden="true">
          {person.avatarUrl ? (
            <img src={person.avatarUrl} alt="" />
          ) : (
            <span>{person.fullName.trim().slice(0, 2).toUpperCase()}</span>
          )}
        </div>

        <div className="coach-person-body">
          <div className="coach-person-top">
            <strong className="coach-person-name">{person.fullName}</strong>
            <span className={`coach-status-pill ${statusTone}`}>{statusLabel}</span>
          </div>

          <div className="coach-person-badges">
            <span className={`coach-meta-badge ${person.lobbyCheckedIn ? 'is-lobby' : 'is-neutral'}`}>
              <CheckCircle2 size={13} aria-hidden="true" />
              {person.lobbyCheckedIn ? 'Tiba di lobi' : 'Belum check-in lobi'}
            </span>
            {person.lockerCode && (
              <span className="coach-meta-badge is-locker">
                <KeyRound size={13} aria-hidden="true" /> Loker {person.lockerCode}
              </span>
            )}
          </div>

          {person.healthNote && (
            <div className="coach-health-disclosure">
              <button
                type="button"
                className="coach-health-trigger"
                aria-expanded={healthOpen}
                onClick={() => setHealthOpen((prev) => !prev)}
              >
                <span className="coach-health-trigger-label">
                  <AlertTriangle size={15} aria-hidden="true" />
                  Catatan medis peserta
                </span>
                <span className="coach-health-trigger-action">
                  {healthOpen ? 'Tutup' : 'Lihat detail'}
                  {healthOpen ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                </span>
              </button>
              {healthOpen && (
                <div className="coach-health-detail">
                  <p>{person.healthNote}</p>
                  <small>
                    Sumber: {person.healthSource === 'snapshot' ? 'Snapshot medis sesi ini' : 'Profil kesehatan aktif'}
                  </small>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="coach-attendance-controls">
        <button
          type="button"
          className={`coach-mark-btn coach-mark-btn--present${person.present === true ? ' is-selected' : ''}`}
          disabled={!canMark || busy}
          aria-pressed={person.present === true}
          onClick={() => onMark(person.customerId, true)}
        >
          <Check size={16} aria-hidden="true" />
          <span>Hadir</span>
        </button>
        <button
          type="button"
          className={`coach-mark-btn coach-mark-btn--absent${person.present === false ? ' is-selected' : ''}`}
          disabled={!canMark || busy}
          aria-pressed={person.present === false}
          onClick={() => onMark(person.customerId, false)}
        >
          <X size={16} aria-hidden="true" />
          <span>Tidak hadir</span>
        </button>
      </div>
    </article>
  )
}
