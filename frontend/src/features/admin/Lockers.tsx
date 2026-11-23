import { Plus, Search } from 'lucide-react'
import { AdminPageHeader } from '../../shared/components/AdminPageHeader'
import { AdminTabBar, type AdminTabItem } from '../../shared/components/AdminTabBar'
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
  const tabs: AdminTabItem<LockerFilterTab>[] = [
    { id: 'all', label: 'Semua', count: state.lockersList.length },
    { id: 'available', label: 'Tersedia', count: state.availableCount },
    { id: 'assigned', label: 'Terisi', count: state.assignedCount },
    { id: 'maintenance', label: 'Perawatan', count: state.maintenanceCount },
    { id: 'archived', label: 'Arsip', count: state.archivedCount },
  ]

  return (
    <section className="admin-workspace">
      <AdminPageHeader
        actions={
          <button type="button" className="button button-create" onClick={() => state.setCreateOpen(true)}>
            <Plus size={15} aria-hidden="true" /> Tambah Loker
          </button>
        }
      />

      {state.data && !state.data.enabled && (
        <div className="panel studio-asset-note">
          Fitur loker sedang nonaktif. Aktifkan di tab Aturan Studio sebelum menetapkan nomor.
        </div>
      )}

      <div className="admin-locker-matrix-section">
        <LockerKpiBanner lockers={state.lockersList} />

        <div className="admin-locker-toolbar">
          <AdminTabBar
            items={tabs}
            activeId={state.filterTab}
            ariaLabel="Filter status loker fisik"
            compact
            onChange={state.setFilterTab}
          />

          <div className="admin-locker-search-box">
            <Search size={14} style={{ color: 'var(--muted)', flexShrink: 0 }} aria-hidden="true" />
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
              onRestore={(locker) => void state.handleRestore(locker)}
            />
          ))}

          {state.data && !state.filteredLockers.length && (
            <div className="panel" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '36px 20px' }}>
              <p style={{ margin: 0, color: 'var(--muted)' }}>
                {state.lockerQuery
                  ? 'Tidak ada loker yang cocok dengan pencarian.'
                  : state.filterTab === 'archived'
                    ? 'Belum ada loker di arsip.'
                    : 'Belum ada loker dalam kategori ini.'}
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
