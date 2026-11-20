import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react'
import { formatDate } from '../../../shared/format'

type Props = {
  date: string
  today: string
  tomorrow: string
  dayAfter: string
  onChangeDate: (next: string) => void
  onStep: (offset: number) => void
}

export function SessionsDateBar({ date, today, tomorrow, dayAfter, onChangeDate, onStep }: Props) {
  return (
    <div className="sessions-date-nav-bar panel">
      <div className="date-pills">
        <button
          type="button"
          className={`chip-button${date === today ? ' chip-primary' : ''}`}
          onClick={() => onChangeDate(today)}
        >
          Hari Ini
        </button>
        <button
          type="button"
          className={`chip-button${date === tomorrow ? ' chip-primary' : ''}`}
          onClick={() => onChangeDate(tomorrow)}
        >
          Besok
        </button>
        <button
          type="button"
          className={`chip-button${date === dayAfter ? ' chip-primary' : ''}`}
          onClick={() => onChangeDate(dayAfter)}
        >
          Lusa
        </button>
      </div>

      <div className="date-stepper-wrap">
        <button
          type="button"
          className="icon-button"
          title="Hari sebelumnya"
          aria-label="Hari sebelumnya"
          onClick={() => onStep(-1)}
        >
          <ChevronLeft size={18} />
        </button>
        <div className="date-display-badge">
          <Calendar size={15} />
          <span>
            {formatDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
          <input
            type="date"
            className="date-stepper-hidden-input"
            value={date}
            onChange={(event) => onChangeDate(event.target.value)}
            aria-label="Pilih tanggal kalender"
          />
        </div>
        <button
          type="button"
          className="icon-button"
          title="Hari berikutnya"
          aria-label="Hari berikutnya"
          onClick={() => onStep(1)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  )
}
