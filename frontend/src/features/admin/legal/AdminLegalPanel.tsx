import { useCallback, useEffect, useState } from 'react'
import { FileText, RefreshCw, ShieldCheck } from 'lucide-react'
import { api, type AdminLegalState } from '../../../shared/api'
import { AdminPageHeader } from '../../../shared/components/AdminPageHeader'
import { AdminStateBox } from '../../../shared/components/AdminStateBox'
import { errorMessage } from '../../../shared/errors'
import { LegalDocumentEditor } from './LegalDocumentEditor'
import { LegalSettingsForm } from './LegalSettingsForm'
import './AdminLegalPanel.css'

export function AdminLegalPanel({
  timezone,
  show,
}: {
  timezone: string
  show: (text: string) => void
}) {
  const [tab, setTab] = useState<'settings' | 'documents'>('settings')
  const [state, setState] = useState<AdminLegalState | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadLegal = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setState(await api<AdminLegalState>('/admin/legal'))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadLegal()
  }, [loadLegal])

  return (
    <section className="admin-legal-shell">
      <AdminPageHeader
        title="Pengaturan Hukum & Privasi"
        description="Kelola identitas badan usaha, penanggung jawab UU PDP, status pengesahan draf atau sah, dan naskah ke-4 dokumen legal publik."
      />

      {loading && !state ? (
        <AdminStateBox variant="loading" message="Memuat pengaturan dan dokumen legal studio..." />
      ) : !state ? (
        <AdminStateBox
          variant="error"
          message={error || 'Pengaturan hukum studio belum dapat dimuat.'}
          action={
            <button type="button" className="button button-outline" onClick={() => void loadLegal()}>
              <RefreshCw size={15} /> Muat ulang
            </button>
          }
        />
      ) : (
        <>
          <div className="admin-tab-bar" role="tablist" aria-label="Menu hukum dan privasi">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'settings'}
              className={`admin-tab-item ${tab === 'settings' ? 'is-active' : ''}`}
              onClick={() => setTab('settings')}
            >
              <ShieldCheck size={16} /> Identitas Legal & Pengesahan
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'documents'}
              className={`admin-tab-item ${tab === 'documents' ? 'is-active' : ''}`}
              onClick={() => setTab('documents')}
            >
              <FileText size={16} /> Editor 4 Dokumen Legal
              <span className="admin-tab-count">{state.documents.length}</span>
            </button>
          </div>

          {tab === 'settings' ? (
            <LegalSettingsForm
              initialSettings={state.settings}
              timezone={timezone}
              onSaved={setState}
              show={show}
            />
          ) : (
            <LegalDocumentEditor
              state={state}
              timezone={timezone}
              onStateUpdated={setState}
              show={show}
            />
          )}
        </>
      )}
    </section>
  )
}
