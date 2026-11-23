import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { api, type ExecutiveMetricsResponse } from '../../shared/api'
import { AdminStateBox } from '../../shared/components/AdminStateBox'
import { AdminTabBar, type AdminTabItem } from '../../shared/components/AdminTabBar'
import { errorMessage } from '../../shared/errors'
import { localTime } from '../../shared/format'
import { ActionRequiredBanner } from './overview/ActionRequiredBanner'
import { CategoryBreakdownCard } from './overview/CategoryBreakdownCard'
import { ExecutiveKpiGrid } from './overview/ExecutiveKpiGrid'
import { StudioPulseCard } from './overview/StudioPulseCard'
import { WeeklyOccupancyChart } from './overview/WeeklyOccupancyChart'
import './overview/SuperadminOverview.css'

type DetailTabId = 'categories' | 'operations'

const DETAIL_TABS: AdminTabItem<DetailTabId>[] = [
  { id: 'categories', label: 'Distribusi Kategori' },
  { id: 'operations', label: 'Operasional & Event' },
]

export function SuperadminOverview({
  timezone = 'Asia/Makassar',
  go,
}: {
  timezone?: string
  go?: (path: string) => void
}) {
  const [data, setData] = useState<ExecutiveMetricsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [detailTab, setDetailTab] = useState<DetailTabId>('categories')

  const loadMetrics = useCallback(async (fresh = false) => {
    if (fresh) setRefreshing(true)
    else setLoading(true)
    setError('')
    try {
      const path = fresh ? '/admin/executive-metrics?fresh=1' : '/admin/executive-metrics'
      const res = await api<ExecutiveMetricsResponse>(path)
      setData(res)
    } catch (problem) {
      setError(errorMessage(problem, 'Gagal memuat ringkasan eksekutif studio.'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadMetrics(false)
  }, [loadMetrics])

  if (loading && !data) {
    return (
      <div className="superadmin-cockpit">
        <AdminStateBox
          variant="loading"
          message="Memuat ringkasan eksekutif studio (pendapatan bersih, okupansi kelas, pencairan, dan prioritas operasional)..."
        />
      </div>
    )
  }

  if (error && !data) {
    return (
      <div className="superadmin-cockpit">
        <AdminStateBox
          variant="error"
          message={error}
          action={
            <button type="button" className="button button-primary" onClick={() => void loadMetrics(true)}>
              Coba lagi
            </button>
          }
        />
      </div>
    )
  }

  if (!data) return null

  return (
    <div className="superadmin-cockpit">
      <div className="cockpit-topbar">
        <span className="cockpit-updated">
          {data.generatedAt
            ? `Data terakhir diperbarui pukul ${localTime(data.generatedAt, timezone)}`
            : 'Ringkasan operasional studio'}
        </span>
        <button
          type="button"
          className="button button-outline cockpit-refresh-btn"
          disabled={refreshing}
          onClick={() => void loadMetrics(true)}
        >
          <RefreshCw size={15} aria-hidden="true" />
          {refreshing ? 'Memperbarui...' : 'Perbarui Data'}
        </button>
      </div>

      {error && (
        <div className="panel live-error" role="alert">
          {error}
        </div>
      )}

      <ActionRequiredBanner data={data} timezone={timezone} go={go} />

      <ExecutiveKpiGrid data={data} />

      <WeeklyOccupancyChart
        weekly={data.weeklyOccupancy}
        weeklyAvgOccupancyPct={data.weeklyAvgOccupancyPct ?? data.avgOccupancyPct}
      />

      <div className="cockpit-detail-section">
        <AdminTabBar
          items={DETAIL_TABS}
          activeId={detailTab}
          ariaLabel="Detail analitik studio"
          onChange={setDetailTab}
        />
        {detailTab === 'categories' ? (
          <CategoryBreakdownCard
            categories={data.categories}
            categoryBasis={data.categoryBasis}
          />
        ) : (
          <StudioPulseCard data={data} go={go} />
        )}
      </div>
    </div>
  )
}
