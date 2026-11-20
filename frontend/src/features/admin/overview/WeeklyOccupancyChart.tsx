import { Activity } from 'lucide-react'
import type { ExecutiveMetricsResponse } from '../../../shared/api'

type Props = {
  weekly: ExecutiveMetricsResponse['weeklyOccupancy']
  avgOccupancyPct: number
}

export function WeeklyOccupancyChart({ weekly, avgOccupancyPct }: Props) {
  return (
    <div className="card analytics-card">
      <div className="card-head">
        <div>
          <h3>Tren Okupansi Matras Mingguan</h3>
          <p>Persentase keterisian kapasitas matras per hari operasional studio.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="tag tag-green" style={{ fontSize: '11px', fontWeight: 700 }}>
            Rata-rata: {avgOccupancyPct}%
          </span>
          <Activity size={18} className="muted-icon" />
        </div>
      </div>
      <div className="chart-container">
        {weekly.length > 0 ? (
          <svg viewBox="0 0 420 180" className="chart-svg" aria-label="Grafik okupansi mingguan">
            <defs>
              <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1e40af" />
                <stop offset="100%" stopColor="#1d4ed8" />
              </linearGradient>
            </defs>
            <line x1="40" y1="30" x2="400" y2="30" stroke="#e2e8f0" strokeDasharray="3 3" />
            <line x1="40" y1="80" x2="400" y2="80" stroke="#e2e8f0" strokeDasharray="3 3" />
            <line x1="40" y1="130" x2="400" y2="130" stroke="#cbd5e1" />
            <text x="15" y="34" fontSize="10" fill="#64748b">100%</text>
            <text x="20" y="84" fontSize="10" fill="#64748b">50%</text>
            <text x="25" y="134" fontSize="10" fill="#64748b">0%</text>
            {weekly.map((item, idx) => {
              const x = 65 + idx * 50
              const barHeight = Math.min(100, Math.max(0, (item.pct / 100) * 100))
              const y = 130 - barHeight
              return (
                <g key={item.date || item.label}>
                  <rect x={x - 14} y={30} width="28" height={100} rx="0" fill="#f1f5f9" />
                  {item.pct > 0 && (
                    <rect x={x - 14} y={y} width="28" height={barHeight} rx="0" fill="url(#barGradient)" />
                  )}
                  <text
                    x={x}
                    y={item.pct > 0 ? Math.max(22, y - 6) : 124}
                    fontSize={item.pct > 0 ? '10' : '9'}
                    fill={item.pct > 0 ? '#1e40af' : '#94a3b8'}
                    textAnchor="middle"
                    fontWeight={item.pct > 0 ? '800' : '600'}
                  >
                    {item.pct}%
                  </text>
                  <text x={x} y="152" fontSize="11" fill="#475569" textAnchor="middle" fontWeight="700">
                    {item.label}
                  </text>
                </g>
              )
            })}
          </svg>
        ) : (
          <p style={{ textAlign: 'center', color: 'var(--muted)', padding: '40px 0' }}>
            Memuat data okupansi studio...
          </p>
        )}
      </div>
    </div>
  )
}
