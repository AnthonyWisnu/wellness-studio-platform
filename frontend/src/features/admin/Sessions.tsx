import { Check, Plus } from 'lucide-react'
import type { PanelProps } from './management-common'
import { AdminDialog } from './AdminDialog'
import { SessionFields } from './SessionFields'
import { SessionsDateBar } from './sessions/SessionsDateBar'
import { SessionsTable } from './sessions/SessionsTable'
import { shiftDay, useAdminSessions } from './sessions/useAdminSessions'

export function AdminSessionsPanel({
  timezone,
  show,
  onChanged,
}: PanelProps & { timezone: string; onChanged: () => void }) {
  const state = useAdminSessions(timezone, show, onChanged)

  return (
    <section className="admin-workspace">
      <div className="admin-workspace-head sessions-head-responsive" style={{ justifyContent: 'flex-end', marginBottom: '10px' }}>
        <button className="button button-create" onClick={state.openCreate}>
          <Plus size={15} /> Buat Sesi
        </button>
      </div>

      <SessionsDateBar
        date={state.date}
        today={state.today}
        tomorrow={shiftDay(state.today, 1)}
        dayAfter={shiftDay(state.today, 2)}
        onChangeDate={state.setDate}
        onStep={(offset) => state.setDate((prev) => shiftDay(prev, offset))}
      />

      <AdminDialog
        open={state.dialogOpen}
        title={state.editing ? 'Ubah sesi kelas' : 'Buat satu sesi'}
        description="Sesi yang telah memiliki booking hanya dapat diubah setelah dibatalkan dan dibuat ulang."
        onClose={() => { state.setDialogOpen(false); state.setEditing(null) }}
        wide
      >
        <form className="live-form admin-dialog-form" onSubmit={(event) => void state.save(event)}>
          <h3>{state.editing ? 'Ubah sesi kelas' : 'Buat satu sesi'}</h3>
          <SessionFields form={state.form} setForm={state.setForm} classes={state.classes} coaches={state.coaches} />
          <div className="admin-form-actions">
            <button
              className="button button-create"
              disabled={state.busy || !state.classes.length || !state.coaches.length}
            >
              <Check size={15} /> Simpan Sesi
            </button>
            {state.editing && (
              <button
                type="button"
                className="button button-text"
                onClick={() => { state.setEditing(null); state.setDialogOpen(false) }}
              >
                Batal Ubah
              </button>
            )}
          </div>
        </form>
      </AdminDialog>

      <div className="admin-session-list">
        <SessionsTable
          rows={state.rows}
          timezone={timezone}
          busy={state.busy}
          onEdit={state.edit}
          onCancel={(row) => void state.cancel(row)}
          onDelete={(row) => void state.remove(row)}
        />
      </div>
    </section>
  )
}
