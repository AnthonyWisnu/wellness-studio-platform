import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { api, type AdminClassType, type AdminSession } from '../../../shared/api'
import { useConfirm } from '../../../shared/confirm-context'
import { errorMessage } from '../../../shared/errors'
import { type Coach, type SessionForm, referenceData, studioTime, studioToday } from '../management-common'

export function shiftDay(current: string, offset: number): string {
  const d = new Date(`${current}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + offset)
  return d.toISOString().slice(0, 10)
}

export function useAdminSessions(
  timezone: string,
  show: (message: string) => void,
  onChanged: () => void,
) {
  const confirm = useConfirm()
  const today = studioToday(timezone)
  const [date, setDate] = useState(() => today)
  const [rows, setRows] = useState<AdminSession[]>([])
  const [classes, setClasses] = useState<AdminClassType[]>([])
  const [coaches, setCoaches] = useState<Coach[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState<SessionForm>({
    classTypeId: '', coachId: '', localDate: today, localStartTime: '09:00', capacity: 12, priceIdr: 0,
  })
  const [busy, setBusy] = useState(false)
  const request = useRef(0)

  const load = useCallback(
    async (day = date) => {
      const current = ++request.current
      const found = await api<AdminSession[]>(`/admin/sessions?date=${encodeURIComponent(day)}`)
      if (current === request.current) setRows(found)
    },
    [date],
  )

  useEffect(() => {
    void load().catch((error) => show(errorMessage(error)))
  }, [load, show])

  useEffect(() => {
    void referenceData()
      .then(([types, people]) => { setClasses(types); setCoaches(people) })
      .catch((error) => show(errorMessage(error)))
  }, [show])

  function openCreate() {
    setEditing(null)
    setForm({ classTypeId: '', coachId: '', localDate: date, localStartTime: '09:00', capacity: 12, priceIdr: 0 })
    setDialogOpen(true)
  }

  function edit(row: AdminSession) {
    setEditing(row.id)
    setForm({
      classTypeId: row.class_type_id, coachId: row.coach_id, localDate: row.local_date.slice(0, 10),
      localStartTime: studioTime(row.starts_at, timezone), capacity: row.capacity, priceIdr: row.price_idr,
    })
    setDialogOpen(true)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    try {
      await api(`/admin/sessions${editing ? `/${editing}` : ''}`, {
        method: editing ? 'PATCH' : 'POST',
        body: form,
      })
      setEditing(null); setDialogOpen(false); setDate(form.localDate)
      await load(form.localDate); onChanged()
      show('Sesi kelas tersimpan.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function cancel(row: AdminSession) {
    if (
      !(await confirm({
        title: 'Batalkan sesi kelas?',
        description: `${row.title} pada ${row.local_date.slice(0, 10)} akan dibatalkan. Booking aktif diproses sesuai aturan pengembalian.`,
        confirmLabel: 'Batalkan sesi',
        tone: 'danger',
      }))
    ) {
      return
    }
    setBusy(true)
    try {
      await api(`/admin/sessions/${row.id}/cancel`, { method: 'POST' })
      await load(); onChanged()
      show('Sesi dibatalkan dan hak peserta diproses oleh backend.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function remove(row: AdminSession) {
    if (
      !(await confirm({
        title: 'Hapus sesi secara permanen?',
        description: `${row.title} (${row.local_date.slice(0, 10)}) akan dihapus jika belum pernah memiliki riwayat booking atau kehadiran.`,
        confirmLabel: 'Hapus sesi',
        tone: 'danger',
      }))
    ) {
      return
    }
    setBusy(true)
    try {
      await api(`/admin/sessions/${row.id}`, { method: 'DELETE' })
      await load()
      onChanged()
      show('Sesi berhasil dihapus permanen.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return {
    today, date, setDate, rows, classes, coaches, editing, setEditing,
    dialogOpen, setDialogOpen, form, setForm, busy, openCreate, edit, save, cancel, remove,
  }
}
