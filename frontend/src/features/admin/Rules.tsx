import { Pencil, Plus, Trash2 } from 'lucide-react'
import { AdminPageHeader } from '../../shared/components/AdminPageHeader'
import { AdminTabBar, type AdminTabItem } from '../../shared/components/AdminTabBar'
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

  const dayTabs: AdminTabItem<string>[] = [
    { id: '0', label: 'Semua Hari', count: state.rows.length },
    ...weekdays.map((dayName, idx) => {
      const dayNum = idx + 1
      const count = state.rows.filter((r) => r.iso_weekday === dayNum).length
      return { id: String(dayNum), label: dayName, count }
    }),
  ]

  return (
    <section className="admin-workspace">
      <AdminPageHeader
        actions={
          <button type="button" className="button button-create" onClick={state.openCreate}>
            <Plus size={15} aria-hidden="true" /> Tambah Aturan
          </button>
        }
      />

      <div style={{ marginBottom: '18px' }}>
        <AdminTabBar
          items={dayTabs}
          activeId={String(state.selectedDay)}
          ariaLabel="Filter hari jadwal berulang"
          compact
          onChange={(id) => state.setSelectedDay(Number(id))}
        />
      </div>

      <RuleEditorDialog
        open={state.dialogOpen}
        editingRule={state.editingRule}
        form={state.form}
        setForm={state.setForm}
        classes={state.classes}
        coaches={state.coaches}
        busy={state.busy}
        onClose={() => {
          state.setDialogOpen(false)
          state.setEditingRule(null)
        }}
        onSave={(event) => void state.save(event)}
      />

      <div className="admin-rule-grid">
        {state.filteredRows.map((row) => (
          <article className="panel admin-rule-card" key={row.id}>
            <div className="admin-rule-card-body">
              <div className="saas-split-badge">
                <span className="saas-split-segment seg-ink">{weekdays[row.iso_weekday - 1]}</span>
                <span className="saas-split-segment seg-blue">{String(row.local_start_time).slice(0, 5)}</span>
              </div>
              <h3>{row.title}</h3>
              <p className="admin-rule-card-meta">
                {row.coach_name} · {formatDate(row.starts_on.slice(0, 10))} s/d {formatDate(row.ends_on.slice(0, 10))}
              </p>
              <div className="admin-rule-card-specs">
                <span>{row.capacity} kursi</span>
                <span aria-hidden="true">·</span>
                <span>{money(row.price_idr)}</span>
              </div>
            </div>
            <div className="admin-rule-card-footer">
              <button type="button" className="button button-outline" disabled={state.busy} onClick={() => state.openEdit(row)}>
                <Pencil size={14} aria-hidden="true" /> Ubah
              </button>
              <button type="button" className="button button-danger" disabled={state.busy} onClick={() => void state.removeRule(row)}>
                <Trash2 size={14} aria-hidden="true" /> Hapus
              </button>
            </div>
          </article>
        ))}
        {!state.filteredRows.length && (
          <div className="panel" style={{ gridColumn: '1 / -1' }}>
            <p style={{ margin: 0, color: 'var(--color-muted)' }}>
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
