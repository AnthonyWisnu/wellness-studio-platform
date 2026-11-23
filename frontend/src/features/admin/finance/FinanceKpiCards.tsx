import { AlertTriangle, CheckCircle2, Clock, Wallet } from 'lucide-react'
import type { FinanceKpi } from './compute-kpi'

export function FinanceKpiCards({ stats }: { stats: FinanceKpi }) {
  const tone = stats.metric3Tone ?? 'normal'

  return (
    <div className="admin-kpi-grid admin-finance-kpi-grid">
      <div className="admin-kpi-card">
        <div className="admin-kpi-head">
          <span>{stats.metric1Label}</span>
          <div className="admin-kpi-icon">
            <Wallet size={16} aria-hidden="true" />
          </div>
        </div>
        <div className="admin-kpi-val admin-finance-kpi-val">{stats.metric1Val}</div>
        <p className="admin-kpi-desc">{stats.metric1Desc}</p>
      </div>

      <div className="admin-kpi-card">
        <div className="admin-kpi-head">
          <span>{stats.metric2Label}</span>
          <div className="admin-kpi-icon is-pine">
            <CheckCircle2 size={16} aria-hidden="true" />
          </div>
        </div>
        <div className="admin-kpi-val admin-finance-kpi-val">{stats.metric2Val}</div>
        <p className="admin-kpi-desc">{stats.metric2Desc}</p>
      </div>

      <div className={`admin-kpi-card${tone === 'danger' ? ' is-kpi-danger' : tone === 'warning' ? ' is-kpi-warning' : ''}`}>
        <div className="admin-kpi-head">
          <span>{stats.metric3Label}</span>
          <div className={`admin-kpi-icon${tone === 'danger' ? ' is-danger' : ' is-bronze'}`}>
            {tone === 'danger' ? <AlertTriangle size={16} aria-hidden="true" /> : <Clock size={16} aria-hidden="true" />}
          </div>
        </div>
        <div className="admin-kpi-val admin-finance-kpi-val">{stats.metric3Val}</div>
        <p className="admin-kpi-desc">{stats.metric3Desc}</p>
      </div>
    </div>
  )
}
