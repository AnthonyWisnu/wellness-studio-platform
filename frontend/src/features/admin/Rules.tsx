import { Pencil, Plus, Trash2 } from 'lucide-react'
import { formatDate, money } from '../../shared/format'
import { type PanelProps, weekdays } from './management-common'
import { RuleEditorDialog } from './rules/RuleEditorDialog'
import { useAdminRules } from './rules/useAdminRules'

export function AdminRulesPanel({
  timezone,
  show,
  onChanged,
}: PanelProps & { timezone: string; onChanged: () => void }) {
  const state = useAdminRules(timezone, show, onChanged)

  return (
    <section className="admin-workspace">
      <div className="admin-workspace-head" style={{ justifyContent: 'flex-end', marginBottom: '10px' }}>
        <button className="button button-create" onClick={state.openCreate}>
          <Plus size={15} /> Tambah Aturan
        </button>
      </div>

      <div className="admin-day-filter-bar" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '20px' }}>
        <button
          type="button"
          className={`button ${state.selectedDay === 0 ? 'button-primary' : 'button-outline'}`}
          style={{ padding: '6px 14px', fontSize: '0.85rem' }}
          onClick={() => state.setSelectedDay(0)}
        >
          Semua Hari ({state.rows.length})
        </button>
        {weekdays.map((dayName, idx) => {
          const dayNum = idx + 1
          const count = state.rows.filter((r) => r.iso_weekday === dayNum).length
          return (
            <button
              key={dayName}
              type="button"
              className={`button ${state.selectedDay === dayNum ? 'button-primary' : 'button-outline'}`}
              style={{ padding: '6px 14px', fontSize: '0.85rem' }}
              onClick={() => state.setSelectedDay(dayNum)}
            >
              {dayName} {count > 0 ? `(${count})` : ''}
            </button>
          )
        })}
      </div>

      <RuleEditorDialog
        open={state.dialogOpen}
        editingRule={state.editingRule}
        form={state.form}
        setForm={state.setForm}
        classes={state.classes}
        coaches={state.coaches}
        busy={state.busy}
        onClose={() => { state.setDialogOpen(false); state.setEditingRule(null) }}
        onSave={(event) => void state.save(event)}
      />

      <div className="admin-entity-grid">
        {state.filteredRows.map((row) => (
          <article className="panel admin-record" key={row.id}>
            <div>
              <div className="saas-split-badge">
                <span className="saas-split-segment seg-ink">{weekdays[row.iso_weekday - 1]}</span>
                <span className="saas-split-segment seg-blue">{String(row.local_start_time).slice(0, 5)}</span>
              </div>
              <h3>{row.title}</h3>
              <p>
                {row.coach_name} · {formatDate(row.starts_on.slice(0, 10))} s/d {formatDate(row.ends_on.slice(0, 10))}
              </p>
              <p>{row.capacity} kursi · {money(row.price_idr)}</p>
            </div>
            <div className="admin-record-actions admin-record-actions-vertical" style={{ width: '132px' }}>
              <button className="button button-outline" disabled={state.busy} onClick={() => state.openEdit(row)}>
                <Pencil size={14} /> Ubah
              </button>
              <button className="button button-danger" disabled={state.busy} onClick={() => void state.removeRule(row)}>
                <Trash2 size={14} /> Hapus
              </button>
            </div>
          </article>
        ))}
        {!state.filteredRows.length && (
          <div className="panel">
            <p>
              {state.selectedDay === 0
                ? 'Belum ada aturan jadwal berulang.'
                : `Belum ada aturan jadwal berulang untuk hari ${weekdays[state.selectedDay - 1]}.`}
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
