import type { CSSProperties } from 'react'
import { Activity } from 'lucide-react'
import type { ExecutiveMetricsResponse } from '../../../shared/api'

type Props = {
  weekly: ExecutiveMetricsResponse['weeklyOccupancy']
  weeklyAvgOccupancyPct: number
}

export function WeeklyOccupancyChart({ weekly, weeklyAvgOccupancyPct }: Props) {
  const totalBooked = weekly.reduce((sum, item) => sum + item.booked, 0)
  const totalCapacity = weekly.reduce((sum, item) => sum + item.capacity, 0)

  return (
    <section className="card analytics-card" aria-label="Tren okupansi mingguan">
      <div className="card-head">
        <div>
          <h3>Tren Okupansi Matras Minggu Ini</h3>
          <p>
            Keterisian kursi per hari operasional ({totalBooked} terisi dari {totalCapacity} kapasitas minggu berjalan).
          </p>
        </div>
        <div className="weekly-occ-head-meta">
          <span className="weekly-occ-badge">Rata-rata minggu ini: {weeklyAvgOccupancyPct}%</span>
          <Activity size={18} className="muted-icon" aria-hidden="true" />
        </div>
      </div>

      <div className="chart-container">
        {weekly.length > 0 ? (
          <div className="weekly-occ-grid" role="list" aria-label="Okupansi harian Senin hingga Minggu">
            {weekly.map((item) => {
              const clamped = Math.min(100, Math.max(0, item.pct))
              const styleVars = { '--occ-pct': `${clamped}%` } as CSSProperties
              return (
                <div
                  key={item.date || item.label}
                  className="weekly-occ-col"
                  role="listitem"
                  title={`${item.label} (${item.date}): ${item.booked}/${item.capacity} kursi (${item.pct}%)`}
                >
                  <span className={`weekly-occ-pct${clamped === 0 ? ' is-zero' : ''}`}>
                    {item.pct}%
                  </span>
                  <div className="weekly-occ-track" aria-hidden="true">
                    <div
                      className={`weekly-occ-fill${clamped >= 80 ? ' is-high' : ''}`}
                      style={{ height: `${clamped}%`, ...styleVars }}
                    />
                  </div>
                  <span className="weekly-occ-day">{item.label}</span>
                  <span className="weekly-occ-ratio">
                    {item.booked}/{item.capacity}
                  </span>
                </div>
              )
            })}
          </div>
        ) : (
          <p className="admin-finance-empty">Belum ada jadwal kelas pada minggu berjalan.</p>
        )}
      </div>
    </section>
  )
}
