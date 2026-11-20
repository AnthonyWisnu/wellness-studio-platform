import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import type { AdminClassType } from '../../../shared/api'
import { referenceData, type Coach } from '../management-common'
import type { ActivityInput } from './event-types'
import { EventActivityRow } from './EventActivityRow'

type Props = {
  activities: ActivityInput[]
  onChange: (items: ActivityInput[]) => void
  show: (msg: string) => void
  startDate: string
  endDate: string
}

export function EventActivitiesInput({ activities, onChange, show, startDate, endDate }: Props) {
  const [classTypes, setClassTypes] = useState<AdminClassType[]>([])
  const [coaches, setCoaches] = useState<Coach[]>([])

  useEffect(() => {
    void referenceData()
      .then(([types, people]) => { setClassTypes(types); setCoaches(people) })
      .catch(() => undefined)
  }, [])

  function addActivity() {
    if (activities.length >= 6) return show('Maksimal 6 sub-kegiatan dalam satu event.')
    const defaultClass = classTypes[0]
    const defaultCoach = coaches[0]
    onChange([
      ...activities,
      {
        title: defaultClass?.title ?? 'Sesi Komunitas Terbuka',
        localDate: startDate,
        category: defaultClass?.category ?? 'Komunitas',
        classTypeId: defaultClass?.id,
        coachId: defaultCoach?.id,
        coachName: defaultCoach?.fullName ?? 'Instruktur Studio',
        isGuestCoach: false,
        guestCoachName: '',
        startTime: '07:00',
        endTime: '08:30',
        capacity: 25,
        priceIdr: 0,
      },
    ])
  }

  function removeActivity(index: number) {
    if (activities.length <= 1) return show('Minimal wajib ada 1 kegiatan dalam event.')
    onChange(activities.filter((_, i) => i !== index))
  }

  function updateRow(idx: number, patch: Partial<ActivityInput>) {
    const next = [...activities]
    next[idx] = { ...next[idx], ...patch }
    onChange(next)
  }

  function handleClassSelect(idx: number, classTypeId: string) {
    if (classTypeId === 'custom') {
      updateRow(idx, { classTypeId: undefined, title: 'Sesi Spesial Tematik', category: 'Komunitas' })
      return
    }
    const selected = classTypes.find((c) => c.id === classTypeId)
    if (selected) updateRow(idx, { classTypeId: selected.id, title: selected.title, category: selected.category })
  }

  function handleCoachSelect(idx: number, coachVal: string) {
    if (coachVal === 'guest') {
      updateRow(idx, { isGuestCoach: true, coachId: undefined, coachName: 'Instruktur Tamu' })
      return
    }
    const selected = coaches.find((c) => c.id === coachVal)
    if (selected) {
      updateRow(idx, {
        isGuestCoach: false,
        coachId: selected.id,
        coachName: selected.fullName,
        guestCoachName: '',
      })
    }
  }

  return (
    <div className="event-activities-form-block">
      <div className="activities-header-bar">
        <span className="eyebrow">SUB-KEGIATAN & KELAS (MAKS. 6 JENIS)</span>
        <button type="button" className="button button-outline" onClick={addActivity}>
          <Plus size={13} /> Tambah Kegiatan
        </button>
      </div>
      <div className="activities-list-container">
        {activities.map((act, idx) => (
          <EventActivityRow
            key={idx}
            act={act}
            classTypes={classTypes}
            coaches={coaches}
            startDate={startDate}
            endDate={endDate}
            onSelectClass={(val) => handleClassSelect(idx, val)}
            onSelectCoach={(val) => handleCoachSelect(idx, val)}
            onUpdate={(patch) => updateRow(idx, patch)}
            onRemove={() => removeActivity(idx)}
          />
        ))}
      </div>
    </div>
  )
}
