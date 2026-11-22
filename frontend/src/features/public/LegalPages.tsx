import { AlertTriangle, ArrowLeft, Cookie, FileText, HeartPulse, ShieldCheck } from 'lucide-react'
import { STUDIO_PROFILE } from '../../config/studio-profile'
import { getLegalDocumentView, type LegalDocumentKind } from './legal-content'

type LegalPageProps = {
  kind: LegalDocumentKind
  studioName: string
  studioAddress?: string
  contactEmail?: string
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

export function LegalPage({ kind, studioName, studioAddress, contactEmail, go }: LegalPageProps) {
  const doc = getLegalDocumentView(kind, { studioName, studioAddress, contactEmail })
  const isDraft = STUDIO_PROFILE.legalStatus !== 'approved'
  const privacyEmail = STUDIO_PROFILE.pdpPicEmail || contactEmail || STUDIO_PROFILE.contactEmail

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
            <AlertTriangle size={15} /> Status Dokumen: {STUDIO_PROFILE.legalStatusBanner}
          </strong>
          <div style={{ marginTop: '4px' }}>
            Halaman ini menampilkan titik awal kontekstual dan belum merupakan jaminan kepatuhan hukum.
            Pengendali data contoh: {STUDIO_PROFILE.legalEntityName} (NIB: {STUDIO_PROFILE.nib}, PIC UU PDP:{' '}
            {STUDIO_PROFILE.pdpPicName}).
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gap: '16px' }}>
        {doc.clauses.map((clause) => (
          <section key={clause.title} className="panel" style={{ padding: '20px' }}>
            <h2 style={{ fontSize: '18px', margin: '0 0 8px' }}>{clause.title}</h2>
            <p style={{ margin: 0, lineHeight: 1.65, color: 'var(--color-muted)' }}>{clause.body}</p>
            {clause.riskReviewNote && (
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
