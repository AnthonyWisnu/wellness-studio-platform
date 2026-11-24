import { memo } from 'react'
import { Trash2, UserPlus } from 'lucide-react'
import type { AdminClassType } from '../../../shared/api'
import { CurrencyInput } from '../../../shared/components/CurrencyInput'
import type { Coach } from '../management-common'
import type { ActivityInput } from './event-types'

type Props = {
  act: ActivityInput
  classTypes: AdminClassType[]
  coaches: Coach[]
  startDate: string
  endDate: string
  onSelectClass: (classTypeId: string) => void
  onSelectCoach: (coachVal: string) => void
  onUpdate: (patch: Partial<ActivityInput>) => void
  onRemove: () => void
}

export const EventActivityRow = memo(function EventActivityRow({
  act,
  classTypes,
  coaches,
  startDate,
  endDate,
  onSelectClass,
  onSelectCoach,
  onUpdate,
  onRemove,
}: Props) {
  return (
    <div className="activity-card-row panel">
      <div className="activity-inputs-grid">
        <label>
          Katalog Jenis Kelas
          <select value={act.classTypeId ?? 'custom'} onChange={(e) => onSelectClass(e.target.value)}>
            <option value="custom">Sesi Khusus Tematik (Kustom)</option>
            {classTypes.map((c) => (
              <option key={c.id} value={c.id}>{c.title} ({c.category})</option>
            ))}
          </select>
        </label>

        {!act.classTypeId && (
          <label>
            Judul Sesi Kustom
            <input
              placeholder="Nama kegiatan"
              value={act.title}
              onChange={(e) => onUpdate({ title: e.target.value })}
              required
            />
          </label>
        )}

        <label>
          Instruktur Pengajar
          <select
            value={act.isGuestCoach ? 'guest' : (act.coachId ?? '')}
            onChange={(e) => onSelectCoach(e.target.value)}
          >
            {coaches.map((c) => (
              <option key={c.id} value={c.id}>{c.fullName} (Pelatih Studio)</option>
            ))}
            <option value="guest">Instruktur Tamu Eksternal</option>
          </select>
        </label>

        {act.isGuestCoach && (
          <label>
            Nama Instruktur Tamu
            <div className="input-with-icon">
              <UserPlus size={14} className="input-icon-lead" />
              <input
                placeholder="Nama instruktur tamu"
                value={act.guestCoachName ?? ''}
                onChange={(e) =>
                  onUpdate({
                    guestCoachName: e.target.value,
                    coachName: e.target.value || 'Instruktur Tamu',
                  })
                }
                required
              />
            </div>
          </label>
        )}

        <label>
          Tanggal kegiatan
          <input
            type="date"
            required
            min={startDate}
            max={endDate}
            value={act.localDate ?? (startDate === endDate ? startDate : '')}
            onChange={(e) => onUpdate({ localDate: e.target.value })}
          />
        </label>

        <label>
          Harga tiket (Rp)
          <CurrencyInput
            min={0}
            value={act.priceIdr}
            onChange={(priceIdr) => onUpdate({ priceIdr })}
            required
          />
        </label>

        <div className="time-split-row">
          <label>
            Jam Mulai
            <input type="time" value={act.startTime} onChange={(e) => onUpdate({ startTime: e.target.value })} required />
          </label>
          <label>
            Jam Selesai
            <input type="time" value={act.endTime} onChange={(e) => onUpdate({ endTime: e.target.value })} required />
          </label>
        </div>

        <label>
          Kapasitas Matras
          <input
            type="number"
            min={1}
            max={500}
            value={act.capacity}
            onChange={(e) => onUpdate({ capacity: Number(e.target.value) })}
            required
          />
        </label>
      </div>

      <div className="activity-row-actions">
        <button
          type="button"
          className="icon-button live-danger"
          onClick={onRemove}
          aria-label="Hapus kegiatan"
          title="Hapus kegiatan"
        >
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  )
})
