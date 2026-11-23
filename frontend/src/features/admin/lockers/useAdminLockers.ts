import { useCallback, useEffect, useState } from 'react'
import { api, type AdminLocker, type AdminLockers, type BatchLockerResult, type EligibleMember } from '../../../shared/api'
import { useConfirm } from '../../../shared/confirm-context'
import { errorMessage } from '../../../shared/errors'

export type LockerFilterTab = 'all' | 'available' | 'assigned' | 'maintenance' | 'archived'

export function useAdminLockers(show: (message: string) => void) {
  const confirm = useConfirm()
  const [data, setData] = useState<AdminLockers | null>(null)
  const [archivedLockers, setArchivedLockers] = useState<AdminLocker[]>([])
  const [members, setMembers] = useState<EligibleMember[]>([])
  const [selectedLocker, setSelectedLocker] = useState<string | null>(null)
  const [editingLocker, setEditingLocker] = useState<AdminLocker | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [filterTab, setFilterTab] = useState<LockerFilterTab>('all')
  const [lockerQuery, setLockerQuery] = useState('')

  const load = useCallback(async () => {
    const [activeRes, archivedRes] = await Promise.all([
      api<AdminLockers>('/admin/lockers?archived=active'),
      api<AdminLockers>('/admin/lockers?archived=archived'),
    ])
    setData(activeRes)
    setArchivedLockers(archivedRes.lockers)
  }, [])

  const loadMembers = useCallback(async (q: string) => {
    setMembers(await api<EligibleMember[]>(`/admin/lockers/eligible-customers?q=${encodeURIComponent(q)}`))
  }, [])

  useEffect(() => {
    void load().catch((error) => show(errorMessage(error)))
    void loadMembers('').catch((error) => show(errorMessage(error)))
  }, [load, loadMembers, show])

  async function handleCreateSingle(code: string) {
    setBusy(true)
    try {
      await api('/admin/lockers', { method: 'POST', body: { code } })
      setCreateOpen(false)
      await load()
      show(`Nomor loker ${code} berhasil ditambahkan.`)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function handleCreateBatch(prefix: string, startNum: number, endNum: number) {
    setBusy(true)
    try {
      const res = await api<BatchLockerResult>('/admin/lockers/batch', {
        method: 'POST',
        body: { prefix, startNum, endNum },
      })
      setCreateOpen(false)
      await load()
      const skippedMsg = res.skippedCodes.length ? ` (${res.skippedCodes.length} nomor dilewati karena sudah ada)` : ''
      show(`Berhasil membuat ${res.createdCount} unit loker baru${skippedMsg}.`)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function handleUpdateCode(id: string, nextCode: string) {
    setBusy(true)
    try {
      const updated = await api<{ code: string }>(`/admin/lockers/${id}`, {
        method: 'PATCH',
        body: { code: nextCode.trim().toUpperCase() },
      })
      setEditingLocker(null)
      await load()
      show(`Kode loker berhasil diubah menjadi ${updated.code}.`)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(locker: AdminLocker) {
    if (
      !(await confirm({
        title: `Arsipkan Loker ${locker.code}?`,
        description:
          'Loker akan dipindahkan ke Arsip agar riwayat pemakaian lama tetap terjaga dan nomor kode dapat dipakai ulang atau dipulihkan kembali.',
        confirmLabel: 'Arsipkan loker',
        tone: 'danger',
      }))
    ) {
      return
    }
    setBusy(true)
    try {
      await api(`/admin/lockers/${locker.id}`, { method: 'DELETE' })
      await load()
      show(`Loker ${locker.code} dipindahkan ke Arsip.`)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function handleRestore(locker: AdminLocker) {
    setBusy(true)
    try {
      await api(`/admin/lockers/${locker.id}/restore`, { method: 'POST' })
      await load()
      show(`Loker ${locker.code} berhasil dipulihkan.`)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleStatus(id: string, active: boolean) {
    const label = data?.lockers.find((l) => l.id === id)?.code ?? 'loker'
    if (!active) {
      if (
        !(await confirm({
          title: `Tandai Loker ${label} dalam Perawatan?`,
          description:
            'Kompartemen ini akan dinonaktifkan sementara dan tidak dapat ditetapkan kepada member hingga diaktifkan kembali.',
          confirmLabel: 'Tandai Perawatan',
          tone: 'primary',
        }))
      ) {
        return
      }
    }
    setBusy(true)
    try {
      await api(`/admin/lockers/${id}/status`, { method: 'PATCH', body: { active } })
      await load()
      show(active ? `Loker ${label} berhasil diaktifkan kembali.` : `Loker ${label} ditandai dalam perawatan.`)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function handleAssign(customerId: string) {
    if (!selectedLocker) return
    setBusy(true)
    try {
      await api(`/admin/lockers/${selectedLocker}/assignment`, { method: 'PUT', body: { customerId } })
      setSelectedLocker(null)
      await Promise.all([load(), loadMembers('')])
      show('Loker berhasil ditetapkan kepada member.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function handleRelease(id: string, label: string) {
    if (
      !(await confirm({
        title: 'Lepas penetapan loker?',
        description: `Loker ${label} tidak lagi ditetapkan kepada member. Riwayat penetapan tetap tersimpan.`,
        confirmLabel: 'Lepas loker',
        tone: 'danger',
      }))
    ) {
      return
    }
    setBusy(true)
    try {
      await api(`/admin/lockers/${id}/assignment`, { method: 'DELETE' })
      await Promise.all([load(), loadMembers('')])
      show('Penetapan loker dilepas. Riwayatnya tetap tersimpan.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const lockersList = data?.lockers ?? []
  const availableCount = lockersList.filter((l) => l.active && !l.customerId).length
  const assignedCount = lockersList.filter((l) => Boolean(l.customerId)).length
  const maintenanceCount = lockersList.filter((l) => !l.active).length
  const archivedCount = archivedLockers.length

  const sourceList = filterTab === 'archived' ? archivedLockers : lockersList
  const filteredLockers = sourceList.filter((row) => {
    if (filterTab === 'available' && (!row.active || Boolean(row.customerId))) return false
    if (filterTab === 'assigned' && !row.customerId) return false
    if (filterTab === 'maintenance' && row.active) return false
    if (lockerQuery.trim()) {
      const q = lockerQuery.toLowerCase()
      const hit =
        row.code.toLowerCase().includes(q) ||
        (row.customerName?.toLowerCase().includes(q) ?? false) ||
        (row.customerEmail?.toLowerCase().includes(q) ?? false)
      if (!hit) return false
    }
    return true
  })

  return {
    data,
    lockersList,
    filteredLockers,
    members,
    selectedLocker,
    setSelectedLocker,
    editingLocker,
    setEditingLocker,
    targetLocker: lockersList.find((l) => l.id === selectedLocker),
    createOpen,
    setCreateOpen,
    busy,
    filterTab,
    setFilterTab,
    lockerQuery,
    setLockerQuery,
    availableCount,
    assignedCount,
    maintenanceCount,
    archivedCount,
    loadMembers,
    handleCreateSingle,
    handleCreateBatch,
    handleUpdateCode,
    handleDelete,
    handleRestore,
    handleToggleStatus,
    handleAssign,
    handleRelease,
  }
}
