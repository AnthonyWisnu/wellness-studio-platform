import { useEffect, useState } from 'react'
import { AlertTriangle, ArrowLeft, Cookie, FileText, HeartPulse, ShieldCheck } from 'lucide-react'
import { api, type LegalSettingsRecord, type PublicLegalDocumentResponse, type RenderedLegalDocument, type Studio } from '../../shared/api'
import { STUDIO_PROFILE } from '../../config/studio-profile'
import { getLegalDocumentView, type LegalDocumentKind } from './legal-content'

type LegalPageProps = {
  kind: LegalDocumentKind
  studioName: string
  studioAddress?: string
  contactEmail?: string
  studio?: Studio | null
  go: (path: string) => void
}

const LEGAL_NAV: Array<{ kind: LegalDocumentKind; path: string; label: string }> = [
  { kind: 'privacy', path: '/kebijakan-privasi', label: 'Kebijakan Privasi' },
  { kind: 'terms', path: '/syarat-ketentuan', label: 'Syarat & Ketentuan' },
  { kind: 'cookies', path: '/kebijakan-cookie', label: 'Kebijakan Cookie' },
  { kind: 'health', path: '/persetujuan-kesehatan', label: 'Data Kesehatan' },
]

function LegalIcon({ kind }: { kind: LegalDocumentKind }) {
  if (kind === 'privacy') return <ShieldCheck size={15} />
  if (kind === 'cookies') return <Cookie size={15} />
  if (kind === 'health') return <HeartPulse size={15} />
  return <FileText size={15} />
}

export function LegalPage({ kind, studioName, studioAddress, contactEmail, studio, go }: LegalPageProps) {
  const [liveData, setLiveData] = useState<PublicLegalDocumentResponse | null>(null)
  const [fetchDone, setFetchDone] = useState(false)

  useEffect(() => {
    let active = true
    setLiveData(null)
    setFetchDone(false)
    void api<PublicLegalDocumentResponse>(`/public/legal/${kind}`)
      .then((res) => {
        if (active) setLiveData(res)
      })
      .catch(() => {
        // Fallback otomatis ke templat lokal jika endpoint belum tersedia
      })
      .finally(() => {
        if (active) setFetchDone(true)
      })
    return () => {
      active = false
    }
  }, [kind, studio?.cancellationCutoffMinutes, studio?.bookingCutoffMinutes, studio?.seatHoldMinutes, studio?.healthRetentionDays, studio?.minWithdrawalIdr])

  if (!liveData && !fetchDone) {
    return (
      <main className="shell" style={{ padding: '48px 20px 72px', maxWidth: '840px' }}>
        <p role="status" style={{ color: 'var(--color-muted)' }}>Memuat dokumen legal...</p>
      </main>
    )
  }

  const fallbackDoc = getLegalDocumentView(kind, { studioName, studioAddress, contactEmail, studio })
  const liveDocument: RenderedLegalDocument | undefined = liveData?.document
  const settings: LegalSettingsRecord | undefined = liveData?.settings

  const doc = liveDocument ?? fallbackDoc
  const isDraft = settings ? settings.legalStatus !== 'approved' : STUDIO_PROFILE.legalStatus !== 'approved'
  const statusBanner = settings?.legalStatusBanner || STUDIO_PROFILE.legalStatusBanner
  const legalEntityName = settings?.legalEntityName || STUDIO_PROFILE.legalEntityName
  const nib = settings?.nib || STUDIO_PROFILE.nib
  const pdpPicName = settings?.pdpPicName || STUDIO_PROFILE.pdpPicName
  const privacyEmail = settings?.pdpPicEmail || STUDIO_PROFILE.pdpPicEmail || contactEmail || STUDIO_PROFILE.contactEmail

  return (
    <main className="shell" style={{ padding: '48px 20px 72px', maxWidth: '840px' }}>
      <button
        type="button"
        className="button button-text"
        onClick={() => go('/')}
        style={{ marginBottom: '20px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
      >
        <ArrowLeft size={16} /> Kembali ke beranda
      </button>

      <header style={{ marginBottom: '20px' }}>
        <span className="eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <LegalIcon kind={kind} /> {doc.eyebrow}
        </span>
        <h1 style={{ margin: '8px 0 8px' }}>{doc.title}</h1>
        <p style={{ color: 'var(--color-muted)', margin: 0 }}>{doc.intro}</p>
      </header>

      {isDraft && (
        <div
          role="note"
          className="panel"
          style={{
            marginBottom: '20px',
            padding: '14px 16px',
            borderLeft: '4px solid #b45309',
            background: '#fffbeb',
            color: '#78350f',
            fontSize: '13px',
            lineHeight: 1.6,
          }}
        >
          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <AlertTriangle size={15} /> Status Dokumen: {statusBanner}
          </strong>
          <div style={{ marginTop: '4px' }}>
            Halaman ini menampilkan draf kontekstual untuk peninjauan konsultan hukum. Pengendali data:{' '}
            {legalEntityName} (NIB: {nib || '-'}, PIC UU PDP: {pdpPicName}).
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gap: '16px' }}>
        {doc.clauses.map((clause) => (
          <section key={clause.title} className="panel" style={{ padding: '20px' }}>
            <h2 style={{ fontSize: '18px', margin: '0 0 8px' }}>{clause.title}</h2>
            <p style={{ margin: 0, lineHeight: 1.65, color: 'var(--color-muted)' }}>{clause.body}</p>
            {isDraft && clause.riskReviewNote && (
              <p
                style={{
                  margin: '12px 0 0',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  background: '#fef3c7',
                  color: '#92400e',
                  fontSize: '12.5px',
                  lineHeight: 1.55,
                }}
              >
                <strong>Klausul Berisiko:</strong> {clause.riskReviewNote}
              </p>
            )}
          </section>
        ))}

        <section className="panel" style={{ padding: '20px' }}>
          <h2 style={{ fontSize: '16px', margin: '0 0 8px' }}>Daftar Dasar Hukum Rujukan</h2>
          <ul style={{ margin: 0, paddingLeft: '18px', color: 'var(--color-muted)', lineHeight: 1.65 }}>
            {doc.legalBasis.map((basis) => (
              <li key={basis}>{basis}</li>
            ))}
          </ul>
          <p style={{ margin: '14px 0 0', fontSize: '12.5px', color: 'var(--color-muted)', lineHeight: 1.55 }}>
            Pengendali Data: <strong>{legalEntityName}</strong>
            {nib ? ` · NIB: ${nib}` : ''} · PIC UU PDP: {pdpPicName}
          </p>
        </section>
      </div>

      <nav
        aria-label="Dokumen legal lainnya"
        style={{ marginTop: '24px', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}
      >
        {LEGAL_NAV.filter((item) => item.kind !== kind).map((item) => (
          <button key={item.kind} type="button" className="button button-outline" onClick={() => go(item.path)}>
            {item.label}
          </button>
        ))}
        {privacyEmail && (
          <a href={`mailto:${privacyEmail}`} className="button button-text legal-contact-link">
            Kontak Privasi: {privacyEmail}
          </a>
        )}
      </nav>
    </main>
  )
}
