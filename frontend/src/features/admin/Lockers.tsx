import { Plus, Search } from 'lucide-react'
import { errorMessage } from '../../shared/errors'
import { LockerAssignDialog } from './lockers/LockerAssignDialog'
import { LockerCard } from './lockers/LockerCard'
import { LockerCreateDialog } from './lockers/LockerCreateDialog'
import { LockerEditDialog } from './lockers/LockerEditDialog'
import { LockerKpiBanner } from './lockers/LockerKpiBanner'
import { useAdminLockers, type LockerFilterTab } from './lockers/useAdminLockers'
import './Management.css'
import './StudioAssets.css'

export function AdminLockersPanel({ show }: { show: (message: string) => void }) {
  const state = useAdminLockers(show)
  const tabs: { key: LockerFilterTab; label: string; count: number }[] = [
    { key: 'all', label: 'Semua', count: state.lockersList.length },
    { key: 'available', label: 'Tersedia', count: state.availableCount },
    { key: 'assigned', label: 'Terisi', count: state.assignedCount },
    { key: 'maintenance', label: 'Perawatan', count: state.maintenanceCount },
  ]

  return (
    <section className="admin-workspace">
      <div className="admin-workspace-head" style={{ justifyContent: 'flex-end', marginBottom: '10px' }}>
        <button className="button button-create" onClick={() => state.setCreateOpen(true)}>
          <Plus size={15} /> Tambah Loker
        </button>
      </div>

      {state.data && !state.data.enabled && (
        <div className="panel studio-asset-note">
          Fitur loker sedang nonaktif. Aktifkan di tab Aturan studio sebelum menetapkan nomor.
        </div>
      )}

      <div className="admin-locker-matrix-section">
        <LockerKpiBanner lockers={state.lockersList} />

        <div className="admin-locker-toolbar">
          <div className="admin-locker-filter-pills">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`admin-locker-filter-btn ${state.filterTab === tab.key ? 'active' : ''}`}
                onClick={() => state.setFilterTab(tab.key)}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          <div className="admin-locker-search-box">
            <Search size={14} style={{ color: 'var(--muted)', flexShrink: 0 }} />
            <input
              type="text"
              placeholder="Cari kode loker atau nama member..."
              value={state.lockerQuery}
              onChange={(e) => state.setLockerQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="admin-entity-grid admin-locker-grid admin-locker-matrix-grid">
          {state.filteredLockers.map((row) => (
            <LockerCard
              key={row.id}
              locker={row}
              busy={state.busy}
              featureEnabled={Boolean(state.data?.enabled)}
              onAssign={(id) => {
                state.setSelectedLocker(id)
                void state.loadMembers('').catch((err) => show(errorMessage(err)))
              }}
              onRelease={(id, code) => void state.handleRelease(id, code)}
              onToggleStatus={(id, active) => void state.handleToggleStatus(id, active)}
              onEdit={(locker) => state.setEditingLocker(locker)}
              onDelete={(locker) => void state.handleDelete(locker)}
            />
          ))}

          {state.data && !state.filteredLockers.length && (
            <div className="panel" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '36px 20px' }}>
              <p style={{ margin: 0, color: 'var(--muted)' }}>
                {state.lockerQuery ? 'Tidak ada loker yang cocok dengan pencarian.' : 'Belum ada loker dalam kategori ini.'}
              </p>
            </div>
          )}
        </div>
      </div>

      <LockerCreateDialog
        open={state.createOpen}
        busy={state.busy}
        onClose={() => state.setCreateOpen(false)}
        onCreateSingle={state.handleCreateSingle}
        onCreateBatch={state.handleCreateBatch}
      />

      <LockerEditDialog
        key={state.editingLocker?.id ?? 'closed'}
        locker={state.editingLocker}
        busy={state.busy}
        onClose={() => state.setEditingLocker(null)}
        onSave={state.handleUpdateCode}
      />

      <LockerAssignDialog
        open={Boolean(state.selectedLocker)}
        lockerCode={state.targetLocker?.code ?? ''}
        members={state.members}
        busy={state.busy}
        onClose={() => state.setSelectedLocker(null)}
        onAssign={state.handleAssign}
        onSearch={(q) => void state.loadMembers(q).catch((err) => show(errorMessage(err)))}
      />
    </section>
  )
}
