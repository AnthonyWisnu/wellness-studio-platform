import { UsersRound } from 'lucide-react'
import type { ExecutiveMetricsResponse } from '../../../shared/api'

const PALETTE = ['#1e40af', '#0f766e', '#5b21b6', '#334155', '#0284c7']

export function CategoryBreakdownCard({
  categories,
}: {
  categories: ExecutiveMetricsResponse['categories']
}) {
  return (
    <div className="card analytics-card">
      <div className="card-head">
        <div>
          <h3>Rasio Popularitas Kategori</h3>
          <p>Sebaran reservasi matras berdasarkan disiplin kebugaran.</p>
        </div>
        <UsersRound size={18} className="muted-icon" />
      </div>
      <div className="category-bars">
        {categories.length > 0 ? (
          categories.map((cat, idx) => {
            const barColor = PALETTE[idx % PALETTE.length]
            return (
              <div key={cat.name} className="cat-progress-item">
                <div className="cat-meta">
                  <span style={{ fontWeight: 600 }}>{cat.name} ({cat.sessionCount} sesi)</span>
                  <strong style={{ color: barColor }}>{cat.pct}%</strong>
                </div>
                <div className="cat-track" style={{ background: '#f1f5f9', height: '10px', borderRadius: 0 }}>
                  <div
                    className="cat-fill"
                    style={{ width: `${cat.pct}%`, backgroundColor: barColor, borderRadius: 0, height: '100%' }}
                  />
                </div>
              </div>
            )
          })
        ) : (
          <p style={{ textAlign: 'center', color: 'var(--muted)', padding: '40px 0' }}>
            Belum ada data kategori sesi aktif.
          </p>
        )}
      </div>
    </div>
  )
}
