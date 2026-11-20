import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api, type AdminClassType, type AdminScheduleRule } from '../../../shared/api'
import { useConfirm } from '../../../shared/confirm-context'
import { errorMessage } from '../../../shared/errors'
import { type Coach, type RuleForm, referenceData, studioToday, weekdays } from '../management-common'

export function useAdminRules(
  timezone: string,
  show: (message: string) => void,
  onChanged: () => void,
) {
  const confirm = useConfirm()
  const today = studioToday(timezone)
  const [rows, setRows] = useState<AdminScheduleRule[]>([])
  const [classes, setClasses] = useState<AdminClassType[]>([])
  const [coaches, setCoaches] = useState<Coach[]>([])
  const [selectedDay, setSelectedDay] = useState<number>(0)
  const [editingRule, setEditingRule] = useState<AdminScheduleRule | null>(null)
  const [form, setForm] = useState<RuleForm>({
    classTypeId: '', coachId: '', localDate: today, localStartTime: '09:00',
    capacity: 12, priceIdr: 0, isoWeekday: 1, startsOn: today, endsOn: today,
  })
  const [busy, setBusy] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)

  const load = useCallback(async () => setRows(await api<AdminScheduleRule[]>('/admin/schedule-rules')), [])

  useEffect(() => {
    void load().catch((error) => show(errorMessage(error)))
    void referenceData()
      .then(([types, people]) => { setClasses(types); setCoaches(people) })
      .catch((error) => show(errorMessage(error)))
  }, [load, show])

  function openCreate() {
    setEditingRule(null)
    setForm({
      classTypeId: classes[0]?.id ?? '', coachId: coaches[0]?.id ?? '', localDate: today,
      localStartTime: '09:00', capacity: classes[0]?.default_capacity ?? 12,
      priceIdr: classes[0]?.default_price_idr ?? 0, isoWeekday: 1, startsOn: today, endsOn: today,
    })
    setDialogOpen(true)
  }

  function openEdit(row: AdminScheduleRule) {
    setEditingRule(row)
    setForm({
      classTypeId: row.class_type_id, coachId: row.coach_id, localDate: today,
      localStartTime: String(row.local_start_time).slice(0, 5), capacity: row.capacity,
      priceIdr: row.price_idr, isoWeekday: row.iso_weekday,
      startsOn: row.starts_on.slice(0, 10), endsOn: row.ends_on.slice(0, 10),
    })
    setDialogOpen(true)
  }

  async function removeRule(row: AdminScheduleRule) {
    const ok = await confirm({
      title: 'Hapus aturan jadwal berulang?',
      description: `Aturan ${row.title} (${weekdays[row.iso_weekday - 1]} pukul ${String(row.local_start_time).slice(0, 5)}) akan dihapus. Sesi mendatang yang belum dipesan akan ikut dihapus.`,
      confirmLabel: 'Hapus aturan',
      tone: 'danger',
    })
    if (!ok) return
    setBusy(true)
    try {
      await api(`/admin/schedule-rules/${row.id}`, { method: 'DELETE' })
      await load(); onChanged()
      show('Aturan jadwal dan sesi mendatang yang belum dipesan berhasil dihapus.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    try {
      if (editingRule) {
        await api(`/admin/schedule-rules/${editingRule.id}`, {
          method: 'PATCH',
          body: {
            coachId: form.coachId, capacity: form.capacity, priceIdr: form.priceIdr,
            localStartTime: form.localStartTime, isoWeekday: form.isoWeekday,
          },
        })
        await load(); setDialogOpen(false); setEditingRule(null); onChanged()
        show('Aturan jadwal berhasil diperbarui dan sesi mendatang disinkronkan.')
      } else {
        const { localDate: _unused, ...body } = form
        void _unused
        const result = await api<{ sessionsCreated: number }>('/admin/schedule-rules', { method: 'POST', body })
        await load(); setDialogOpen(false)
        setForm({ ...form, localDate: today, startsOn: today, endsOn: today })
        onChanged()
        show(`Aturan jadwal tersimpan; ${result.sessionsCreated} sesi dibuat.`)
      }
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return {
    rows,
    filteredRows: selectedDay === 0 ? rows : rows.filter((r) => r.iso_weekday === selectedDay),
    classes,
    coaches,
    selectedDay,
    setSelectedDay,
    editingRule,
    setEditingRule,
    form,
    setForm,
    busy,
    dialogOpen,
    setDialogOpen,
    openCreate,
    openEdit,
    removeRule,
    save,
  }
}
