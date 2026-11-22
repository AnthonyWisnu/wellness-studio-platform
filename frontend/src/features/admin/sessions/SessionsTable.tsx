import { Pencil, Trash2 } from 'lucide-react'
import type { AdminSession } from '../../../shared/api'
import { formatDate, money } from '../../../shared/format'
import { studioTime } from '../management-common'

type Props = {
  rows: AdminSession[]
  timezone: string
  busy: boolean
  onEdit: (row: AdminSession) => void
  onCancel: (row: AdminSession) => void
  onDelete: (row: AdminSession) => void
}

export function SessionsTable({ rows, timezone, busy, onEdit, onCancel, onDelete }: Props) {
  if (!rows.length) {
    return (
      <div className="panel" style={{ border: 0 }}>
        <p>Belum ada sesi pada tanggal ini.</p>
      </div>
    )
  }

  return (
    <table className="admin-session-table">
      <thead>
        <tr>
          <th>Waktu & Hari</th>
          <th>Kelas & Pelatih</th>
          <th className="admin-th-price">Tarif</th>
          <th className="admin-th-action">Aksi</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr className="admin-record admin-session-row" key={row.id}>
            <td className="admin-session-time-td">
              <div className="admin-session-time-col">
                <strong>{studioTime(row.starts_at, timezone)}</strong>
                <span>
                  {formatDate(row.local_date.slice(0, 10), {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })}
                </span>
              </div>
            </td>
            <td className="admin-session-main-col">
              <div className="saas-split-badge">
                <span className="saas-split-segment seg-ink">SESI STUDIO</span>
                <span
                  className={`saas-split-segment ${
                    row.status === 'cancelled'
                      ? 'seg-red'
                      : row.status === 'scheduled'
                        ? 'seg-green'
                        : 'seg-slate'
                  }`}
                >
                  {row.status === 'cancelled'
                    ? 'DIBATALKAN'
                    : row.status === 'scheduled'
                      ? 'TERJADWAL'
                      : 'SELESAI'}
                </span>
              </div>
              <h3>{row.title}</h3>
              <p>
                {row.coach_name} · {row.capacity} kursi
              </p>
            </td>
            <td className="admin-session-price-col">
              <strong>{money(row.price_idr)}</strong>
            </td>
            <td className="admin-session-actions-td">
              <div className="admin-session-actions-col">
                {row.status === 'scheduled' ? (
                  <div className="admin-record-actions admin-record-actions-vertical">
                    <button type="button" className="button button-outline" disabled={busy} onClick={() => onEdit(row)}>
                      <Pencil size={14} /> Ubah
                    </button>
                    <button type="button" className="button button-danger" disabled={busy} onClick={() => onCancel(row)}>
                      Batalkan
                    </button>
                    <button
                      type="button"
                      className="button button-outline admin-session-delete-btn"
                      disabled={busy}
                      onClick={() => onDelete(row)}
                    >
                      <Trash2 size={14} /> Hapus
                    </button>
                  </div>
                ) : row.status === 'cancelled' ? (
                  <div className="admin-record-actions admin-record-actions-vertical">
                    <span className="tag tag-red">Dibatalkan</span>
                    <button
                      type="button"
                      className="button button-outline admin-session-delete-btn"
                      disabled={busy}
                      onClick={() => onDelete(row)}
                    >
                      <Trash2 size={14} /> Hapus
                    </button>
                  </div>
                ) : (
                  <span className="admin-account-no-action">Sesi Selesai</span>
                )}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
