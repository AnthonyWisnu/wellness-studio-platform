import { Archive, Calendar, LockKeyhole, Pencil, RefreshCw, RotateCcw, Wrench } from 'lucide-react'
import type { AdminLocker } from '../../../shared/api'
import { formatDate } from '../../../shared/format'

type Props = {
  locker: AdminLocker
  busy: boolean
  featureEnabled: boolean
  onAssign: (lockerId: string) => void
  onRelease: (lockerId: string, code: string) => void
  onToggleStatus: (lockerId: string, active: boolean) => void
  onEdit: (locker: AdminLocker) => void
  onDelete: (locker: AdminLocker) => void
  onRestore?: (locker: AdminLocker) => void
}

export function LockerCard({
  locker,
  busy,
  featureEnabled,
  onAssign,
  onRelease,
  onToggleStatus,
  onEdit,
  onDelete,
  onRestore,
}: Props) {
  const isArchived = Boolean(locker.deletedAt)
  const isMaintenance = !isArchived && !locker.active
  const isAssigned = !isArchived && Boolean(locker.customerId)
  const isAvailable = !isArchived && locker.active && !isAssigned

  const initials = locker.customerName
    ? locker.customerName
        .split(' ')
        .filter(Boolean)
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'MB'

  const cardStatusClass = isMaintenance
    ? 'maintenance'
    : isAssigned
      ? 'assigned'
      : 'available'

  return (
    <article className={`panel admin-record admin-locker-card admin-locker-box ${cardStatusClass}`}>
      <div className="admin-locker-box-top">
        <div className="saas-split-badge">
          <span className="saas-split-segment seg-ink">LOKER {locker.code}</span>
          {isArchived && <span className="saas-split-segment seg-slate">Arsip</span>}
          {isMaintenance && (
            <span className="saas-split-segment seg-amber">Perawatan</span>
          )}
          {isAssigned && (
            <span className="saas-split-segment seg-blue">Terisi</span>
          )}
          {isAvailable && (
            <span className="saas-split-segment seg-green">Tersedia</span>
          )}
        </div>
        {!isArchived && (
          <div className="admin-locker-card-tools">
            <button
              type="button"
              className="admin-locker-tool-btn"
              aria-label={`Ubah kode loker ${locker.code}`}
              title="Ubah kode loker"
              disabled={busy}
              onClick={() => onEdit(locker)}
            >
              <Pencil size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="admin-locker-tool-btn danger"
              aria-label={`Arsipkan loker ${locker.code}`}
              title={isAssigned ? 'Lepas penetapan member sebelum mengarsipkan' : 'Arsipkan loker'}
              disabled={busy || isAssigned}
              onClick={() => onDelete(locker)}
            >
              <Archive size={15} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <div className="admin-locker-box-center">
        {isArchived && (
          <div className="admin-locker-maintenance-state">
            <div className="admin-locker-maintenance-icon-wrap">
              <Archive size={20} aria-hidden="true" />
            </div>
            <div className="admin-locker-maintenance-text">
              <strong>Loker Diarsipkan</strong>
              <span>Riwayat penetapan lama tetap tersimpan aman.</span>
            </div>
          </div>
        )}
        {isMaintenance && (
          <div className="admin-locker-maintenance-state">
            <div className="admin-locker-maintenance-icon-wrap">
              <Wrench size={20} />
            </div>
            <div className="admin-locker-maintenance-text">
              <strong>Dalam Pemeliharaan</strong>
              <span>Kompartemen sedang diperbaiki atau kunci diganti.</span>
            </div>
          </div>
        )}

        {isAssigned && (
          <div className="admin-locker-occupant">
            <div className="admin-locker-occupant-profile">
              <div className="admin-locker-avatar">{initials}</div>
              <div className="admin-locker-occupant-info">
                <strong className="admin-locker-occupant-name">{locker.customerName}</strong>
                <span
                  className="admin-locker-occupant-email"
                  title={locker.customerEmail ?? undefined}
                >
                  {locker.customerEmail}
                </span>
              </div>
            </div>
            <div className="admin-locker-validity-pill">
              <Calendar size={12} style={{ flexShrink: 0 }} />
              <span>Paket s/d {formatDate(locker.membershipEndsOn!)}</span>
            </div>
          </div>
        )}

        {isAvailable && (
          <div className="admin-locker-vacant">
            <div className="admin-locker-vacant-icon-wrap">
              <LockKeyhole size={18} />
            </div>
            <div className="admin-locker-vacant-text">
              <strong>Siap Ditetapkan</strong>
              <span>Slot kosong untuk member</span>
            </div>
          </div>
        )}
      </div>

      <div className="admin-locker-box-action">
        {isArchived && onRestore && (
          <div className="admin-locker-available-actions">
            <button
              type="button"
              className="button button-outline admin-locker-action-btn reactivate"
              disabled={busy}
              onClick={() => onRestore(locker)}
            >
              <RotateCcw size={14} aria-hidden="true" /> Pulihkan Loker
            </button>
          </div>
        )}

        {isMaintenance && (
          <div className="admin-locker-available-actions">
            <button
              type="button"
              className="button button-outline admin-locker-action-btn reactivate"
              disabled={busy || !featureEnabled}
              onClick={() => onToggleStatus(locker.id, true)}
            >
              <RefreshCw size={14} /> Aktifkan Kembali Loker
            </button>
            <span className="admin-locker-status-note">Loker sedang nonaktif</span>
          </div>
        )}

        {isAssigned && (
          <div className="admin-locker-available-actions">
            <button
              type="button"
              className="button button-outline admin-locker-action-btn danger"
              disabled={busy}
              onClick={() => onRelease(locker.id, locker.code)}
            >
              Lepas Loker
            </button>
            <span className="admin-locker-status-note">Slot terkunci oleh member aktif</span>
          </div>
        )}

        {isAvailable && (
          <div className="admin-locker-available-actions">
            <button
              type="button"
              className="button button-outline admin-locker-action-btn primary"
              disabled={busy || !featureEnabled}
              onClick={() => onAssign(locker.id)}
            >
              Tetapkan Member
            </button>
            <button
              type="button"
              className="admin-locker-toggle-status-link"
              disabled={busy}
              onClick={() => onToggleStatus(locker.id, false)}
            >
              <Wrench size={12} /> Tandai Perawatan
            </button>
          </div>
        )}
      </div>
    </article>
  )
}
