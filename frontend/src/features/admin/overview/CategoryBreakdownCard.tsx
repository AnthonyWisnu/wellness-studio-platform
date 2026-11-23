import { UsersRound } from 'lucide-react'
import type { ExecutiveMetricsResponse } from '../../../shared/api'

const PALETTE = ['#1e40af', '#0f766e', '#5b21b6', '#334155', '#0284c7']

type Props = {
  categories: ExecutiveMetricsResponse['categories']
  categoryBasis?: 'bookings' | 'sessions'
}

export function CategoryBreakdownCard({ categories, categoryBasis = 'bookings' }: Props) {
  const subtitle =
    categoryBasis === 'bookings'
      ? 'Porsi reservasi peserta terkonfirmasi per kategori pada bulan berjalan.'
      : 'Belum ada reservasi bulan ini; menampilkan sebaran jumlah sesi terjadwal per kategori.'

  return (
    <section className="card analytics-card" aria-label="Distribusi kategori kelas">
      <div className="card-head">
        <div>
          <h3>Popularitas Kategori Kelas</h3>
          <p>{subtitle}</p>
        </div>
        <UsersRound size={18} className="muted-icon" aria-hidden="true" />
      </div>
      <div className="category-bars">
        {categories.length > 0 ? (
          categories.map((cat, idx) => {
            const barColor = PALETTE[idx % PALETTE.length]
            const bookings = cat.bookingCount ?? 0
            return (
              <div key={cat.name} className="cat-progress-item">
                <div className="cat-meta">
                  <span style={{ fontWeight: 600 }}>
                    {cat.name} ({bookings} reservasi · {cat.sessionCount} sesi)
                  </span>
                  <strong style={{ color: barColor }}>{cat.pct}%</strong>
                </div>
                <div className="cat-track">
                  <div
                    className="cat-fill"
                    style={{ width: `${cat.pct}%`, backgroundColor: barColor }}
                  />
                </div>
              </div>
            )
          })
        ) : (
          <p className="admin-finance-empty">Belum ada data kategori sesi aktif pada bulan berjalan.</p>
        )}
      </div>
    </section>
  )
}
