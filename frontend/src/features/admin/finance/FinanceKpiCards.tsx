import { CheckCircle2, Clock, DollarSign } from 'lucide-react'
import type { FinanceKpi } from './compute-kpi'

export function FinanceKpiCards({ stats }: { stats: FinanceKpi }) {
  return (
    <div className="admin-kpi-grid" style={{ marginBottom: '20px' }}>
      <div className="admin-kpi-card">
        <div className="admin-kpi-head">
          <span>{stats.metric1Label}</span>
          <div className="admin-kpi-icon">
            <DollarSign size={16} />
          </div>
        </div>
        <div className="admin-kpi-val" style={{ fontSize: '22px' }}>{stats.metric1Val}</div>
        <p className="admin-kpi-desc">{stats.metric1Desc}</p>
      </div>
      <div className="admin-kpi-card">
        <div className="admin-kpi-head">
          <span>{stats.metric2Label}</span>
          <div className="admin-kpi-icon" style={{ background: 'var(--badge-pine-bg)', color: 'var(--badge-pine-ink)' }}>
            <CheckCircle2 size={16} />
          </div>
        </div>
        <div className="admin-kpi-val" style={{ fontSize: '22px' }}>{stats.metric2Val}</div>
        <p className="admin-kpi-desc">{stats.metric2Desc}</p>
      </div>
      <div className="admin-kpi-card">
        <div className="admin-kpi-head">
          <span>{stats.metric3Label}</span>
          <div className="admin-kpi-icon" style={{ background: 'var(--badge-bronze-bg)', color: 'var(--badge-bronze-ink)' }}>
            <Clock size={16} />
          </div>
        </div>
        <div className="admin-kpi-val" style={{ fontSize: '22px' }}>{stats.metric3Val}</div>
        <p className="admin-kpi-desc">{stats.metric3Desc}</p>
      </div>
    </div>
  )
}
