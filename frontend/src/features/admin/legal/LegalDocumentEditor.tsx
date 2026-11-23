import { useEffect, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, Check, Copy, ExternalLink, Eye, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import {
  api,
  type AdminLegalDocumentRecord,
  type AdminLegalState,
  type LegalClause,
  type LegalDocumentKind,
  type LegalSettingsRecord,
  type LegalVariableInfo,
} from '../../../shared/api'
import { useConfirm } from '../../../shared/confirm-context'
import { errorMessage } from '../../../shared/errors'
import { localDateTime } from '../../../shared/format'

const DOC_TABS: Array<{ kind: LegalDocumentKind; label: string; publicPath: string }> = [
  { kind: 'privacy', label: 'Kebijakan Privasi', publicPath: '/kebijakan-privasi' },
  { kind: 'terms', label: 'Syarat & Ketentuan', publicPath: '/syarat-ketentuan' },
  { kind: 'cookies', label: 'Kebijakan Cookie', publicPath: '/kebijakan-cookie' },
  { kind: 'health', label: 'Data Kesehatan', publicPath: '/persetujuan-kesehatan' },
]

type Props = {
  state: AdminLegalState
  timezone: string
  onStateUpdated: (nextState: AdminLegalState) => void
  show: (text: string) => void
}

function resolvePreview(template: string, variables: LegalVariableInfo[]): string {
  const dict = new Map(variables.map((v) => [v.key, v.currentValue]))
  return template.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (match, key: string) => dict.get(key) ?? match)
}

export function LegalDocumentEditor({ state, timezone, onStateUpdated, show }: Props) {
  const confirm = useConfirm()
  const [activeKind, setActiveKind] = useState<LegalDocumentKind>('privacy')
  const [previewMode, setPreviewMode] = useState(false)
  const [busy, setBusy] = useState(false)

  const currentDoc: AdminLegalDocumentRecord =
    state.documents.find((doc) => doc.kind === activeKind) ?? state.documents[0]

  const [title, setTitle] = useState(currentDoc.title)
  const [intro, setIntro] = useState(currentDoc.intro)
  const [clauses, setClauses] = useState<LegalClause[]>(currentDoc.clauses)
  const [legalBasis, setLegalBasis] = useState<string[]>(currentDoc.legalBasis)
  const [changeNote, setChangeNote] = useState('')

  useEffect(() => {
    setTitle(currentDoc.title)
    setIntro(currentDoc.intro)
    setClauses(currentDoc.clauses.map((c) => ({ ...c })))
    setLegalBasis([...currentDoc.legalBasis])
    setChangeNote('')
  }, [activeKind, currentDoc.activeVersion, currentDoc.updatedAt, currentDoc.title, currentDoc.intro, currentDoc.clauses, currentDoc.legalBasis])

  const meta = DOC_TABS.find((t) => t.kind === activeKind) ?? DOC_TABS[0]
  const settings: LegalSettingsRecord = state.settings

  async function copyToken(token: string) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(token)
        show(`Token ${token} disalin ke clipboard.`)
      } else {
        show(`Gunakan token: ${token}`)
      }
    } catch {
      show(`Gunakan token: ${token}`)
    }
  }

  function updateClause(index: number, patch: Partial<LegalClause>) {
    setClauses((prev) => prev.map((c, idx) => (idx === index ? { ...c, ...patch } : c)))
  }

  function moveClause(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= clauses.length) return
    setClauses((prev) => {
      const next = [...prev]
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return next
    })
  }

  function removeClause(index: number) {
    if (clauses.length <= 1) return
    setClauses((prev) => prev.filter((_, idx) => idx !== index))
  }

  function addClause() {
    if (clauses.length >= 25) return
    setClauses((prev) => [
      ...prev,
      { title: `${prev.length + 1}. Pasal Baru`, body: 'Tuliskan ketentuan pasal di sini.' },
    ])
  }

  function updateBasis(index: number, value: string) {
    setLegalBasis((prev) => prev.map((item, idx) => (idx === index ? value : item)))
  }

  function removeBasis(index: number) {
    if (legalBasis.length <= 1) return
    setLegalBasis((prev) => prev.filter((_, idx) => idx !== index))
  }

  function addBasis() {
    if (legalBasis.length >= 20) return
    setLegalBasis((prev) => [...prev, ''])
  }

  async function handlePublish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanBasis = legalBasis.map((b) => b.trim()).filter(Boolean)
    if (!cleanBasis.length) {
      show('Minimal 1 rujukan dasar hukum wajib diisi.')
      return
    }
    const ok = await confirm({
      title: `Publikasikan versi baru ${meta.label}?`,
      description:
        'Sistem akan menaikkan nomor versi dokumen, menyimpan arsip revisi sebelumnya secara permanen, dan langsung memperbarui halaman publik serta pencatatan persetujuan baru.',
      confirmLabel: 'Publikasikan versi baru',
    })
    if (!ok) return

    setBusy(true)
    try {
      const next = await api<AdminLegalState>(`/admin/legal/documents/${activeKind}`, {
        method: 'PUT',
        body: {
          title: title.trim(),
          intro: intro.trim(),
          clauses: clauses.map((c) => ({
            title: c.title.trim(),
            body: c.body.trim(),
            ...(c.riskReviewNote?.trim() ? { riskReviewNote: c.riskReviewNote.trim() } : {}),
          })),
          legalBasis: cleanBasis,
          ...(changeNote.trim() ? { changeNote: changeNote.trim() } : {}),
        },
      })
      onStateUpdated(next)
      setChangeNote('')
      show(`Versi baru ${meta.label} berhasil dipublikasikan.`)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function handleReset() {
    const ok = await confirm({
      title: `Pulihkan ${meta.label} ke templat baku?`,
      description:
        'Naskah saat ini akan diganti dengan templat standar UU PDP/UU PK sambil tetap mencatat versi revisi baru di riwayat audit.',
      confirmLabel: 'Pulihkan templat baku',
      tone: 'danger',
    })
    if (!ok) return

    setBusy(true)
    try {
      const next = await api<AdminLegalState>(`/admin/legal/documents/${activeKind}/reset`, {
        method: 'POST',
      })
      onStateUpdated(next)
      show(`${meta.label} dipulihkan ke templat baku dan dicatat sebagai versi baru.`)
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="admin-legal-shell">
      <div className="admin-tab-bar is-compact" role="tablist" aria-label="Pilih dokumen legal">
        {DOC_TABS.map((tab) => (
          <button
            key={tab.kind}
            type="button"
            role="tab"
            aria-selected={activeKind === tab.kind}
            className={`admin-tab-item ${activeKind === tab.kind ? 'is-active' : ''}`}
            onClick={() => {
              setActiveKind(tab.kind)
              setPreviewMode(false)
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="admin-legal-doc-meta">
        <div className="admin-legal-doc-meta-info">
          <span className="admin-legal-status-pill">VERSI AKTIF: {currentDoc.activeVersion.toUpperCase()}</span>
          {currentDoc.updatedAt && (
            <span>Diperbarui {localDateTime(currentDoc.updatedAt, timezone)}</span>
          )}
        </div>
        <div className="admin-legal-doc-meta-actions">
          <button
            type="button"
            className="button button-outline"
            onClick={() => setPreviewMode((prev) => !prev)}
          >
            {previewMode ? <Pencil size={15} /> : <Eye size={15} />}
            {previewMode ? 'Kembali ke Editor' : 'Pratinjau Hasil Render'}
          </button>
          <a
            href={meta.publicPath}
            target="_blank"
            rel="noopener noreferrer"
            className="button button-outline"
          >
            <ExternalLink size={15} /> Lihat Halaman Publik
          </a>
        </div>
      </div>

      <div className="admin-legal-vars-box">
        <div className="admin-legal-vars-head">
          <strong style={{ fontSize: '13px' }}>
            Variabel Sistem Otomatis (klik untuk menyalin token ke clipboard)
          </strong>
          <small style={{ color: 'var(--color-muted)' }}>
            Nilai angka otomatis mengikuti Aturan Studio & Identitas Legal saat halaman dibuka pelanggan.
          </small>
        </div>
        <div className="admin-legal-vars-grid">
          {state.placeholderVariables.map((v) => (
            <button
              key={v.key}
              type="button"
              className="admin-legal-var-chip"
              onClick={() => void copyToken(v.token)}
              title={`${v.label}: ${v.currentValue}`}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <code>{v.token}</code> <Copy size={11} />
              </span>
              <span>
                {v.label}: {v.currentValue}
              </span>
            </button>
          ))}
        </div>
      </div>

      {previewMode ? (
        <div className="panel" style={{ padding: '22px', display: 'grid', gap: '14px' }}>
          <span className="eyebrow">
            PRATINJAU PUBLIK ({settings.legalStatus === 'approved' ? 'STATUS DISAHKAN' : 'STATUS DRAF'})
          </span>
          <h3 style={{ margin: 0, fontSize: '24px' }}>{resolvePreview(title, state.placeholderVariables)}</h3>
          <p style={{ margin: 0, color: 'var(--color-muted)', lineHeight: 1.65 }}>
            {resolvePreview(intro, state.placeholderVariables)}
          </p>
          {clauses.map((clause, index) => (
            <section
              key={`preview-${index}`}
              style={{ borderTop: '1px solid var(--color-border)', paddingTop: '12px' }}
            >
              <h4 style={{ margin: '0 0 6px', fontSize: '16px' }}>
                {resolvePreview(clause.title, state.placeholderVariables)}
              </h4>
              <p style={{ margin: 0, color: 'var(--color-muted)', lineHeight: 1.65 }}>
                {resolvePreview(clause.body, state.placeholderVariables)}
              </p>
              {settings.legalStatus !== 'approved' && clause.riskReviewNote?.trim() && (
                <p
                  style={{
                    margin: '10px 0 0',
                    padding: '10px 12px',
                    background: '#fef3c7',
                    color: '#92400e',
                    fontSize: '12.5px',
                  }}
                >
                  <strong>Klausul Berisiko:</strong>{' '}
                  {resolvePreview(clause.riskReviewNote, state.placeholderVariables)}
                </p>
              )}
            </section>
          ))}
          <section style={{ borderTop: '1px solid var(--color-border)', paddingTop: '12px' }}>
            <h4 style={{ margin: '0 0 8px', fontSize: '15px' }}>Daftar Dasar Hukum Rujukan</h4>
            <ul style={{ margin: 0, paddingLeft: '18px', color: 'var(--color-muted)', lineHeight: 1.6 }}>
              {legalBasis
                .map((b) => b.trim())
                .filter(Boolean)
                .map((b, idx) => (
                  <li key={`prev-basis-${idx}`}>{resolvePreview(b, state.placeholderVariables)}</li>
                ))}
            </ul>
          </section>
        </div>
      ) : (
        <form className="panel live-form" onSubmit={(e) => void handlePublish(e)}>
          <label>
            Judul Dokumen
            <input
              required
              minLength={3}
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label>
            Teks Pengantar (Intro)
            <textarea
              required
              minLength={5}
              maxLength={4000}
              rows={3}
              value={intro}
              onChange={(e) => setIntro(e.target.value)}
            />
          </label>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <strong>Daftar Pasal ({clauses.length}/25)</strong>
            <button
              type="button"
              className="button button-outline"
              onClick={addClause}
              disabled={clauses.length >= 25}
              style={{ minHeight: '44px' }}
            >
              <Plus size={15} /> Tambah Pasal
            </button>
          </div>

          <div style={{ display: 'grid', gap: '12px' }}>
            {clauses.map((clause, index) => (
              <div className="admin-legal-clause-card" key={`clause-${index}`}>
                <div className="admin-legal-clause-head">
                  <strong style={{ fontSize: '13.5px' }}>Pasal #{index + 1}</strong>
                  <div className="admin-legal-clause-controls">
                    <button
                      type="button"
                      className="button button-outline"
                      aria-label={`Geser pasal ${index + 1} ke atas`}
                      disabled={index === 0}
                      onClick={() => moveClause(index, -1)}
                    >
                      <ArrowUp size={14} /> Naik
                    </button>
                    <button
                      type="button"
                      className="button button-outline"
                      aria-label={`Geser pasal ${index + 1} ke bawah`}
                      disabled={index === clauses.length - 1}
                      onClick={() => moveClause(index, 1)}
                    >
                      <ArrowDown size={14} /> Turun
                    </button>
                    <button
                      type="button"
                      className="button button-outline"
                      aria-label={`Hapus pasal ${index + 1}`}
                      disabled={clauses.length <= 1}
                      onClick={() => removeClause(index)}
                    >
                      <Trash2 size={14} /> Hapus
                    </button>
                  </div>
                </div>
                <label>
                  Judul Pasal
                  <input
                    required
                    minLength={2}
                    maxLength={200}
                    value={clause.title}
                    onChange={(e) => updateClause(index, { title: e.target.value })}
                  />
                </label>
                <label>
                  Isi Pasal
                  <textarea
                    required
                    minLength={5}
                    maxLength={8000}
                    rows={4}
                    value={clause.body}
                    onChange={(e) => updateClause(index, { body: e.target.value })}
                  />
                </label>
                <label>
                  Catatan Tinjauan Risiko Hukum (opsional, hanya tampil saat status Draf)
                  <textarea
                    maxLength={2000}
                    rows={2}
                    value={clause.riskReviewNote ?? ''}
                    onChange={(e) => updateClause(index, { riskReviewNote: e.target.value })}
                    placeholder="Kosongkan jika tidak ada catatan tinjauan khusus"
                  />
                </label>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
            <strong>Daftar Dasar Hukum Rujukan ({legalBasis.length}/20)</strong>
            <button
              type="button"
              className="button button-outline"
              onClick={addBasis}
              disabled={legalBasis.length >= 20}
              style={{ minHeight: '44px' }}
            >
              <Plus size={15} /> Tambah Rujukan
            </button>
          </div>

          <div style={{ display: 'grid', gap: '8px' }}>
            {legalBasis.map((basis, index) => (
              <div className="admin-legal-basis-row" key={`basis-${index}`}>
                <input
                  aria-label={`Dasar hukum rujukan ${index + 1}`}
                  maxLength={500}
                  value={basis}
                  onChange={(e) => updateBasis(index, e.target.value)}
                  placeholder="Contoh: UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi"
                />
                <button
                  type="button"
                  className="button button-outline"
                  disabled={legalBasis.length <= 1}
                  onClick={() => removeBasis(index)}
                  aria-label={`Hapus rujukan ${index + 1}`}
                >
                  <Trash2 size={14} /> Hapus
                </button>
              </div>
            ))}
          </div>

          <label style={{ marginTop: '8px' }}>
            Catatan Perubahan Revisi (opsional, dicatat di jejak audit)
            <input
              maxLength={300}
              value={changeNote}
              onChange={(e) => setChangeNote(e.target.value)}
              placeholder="Contoh: Penyesuaian klausul retensi dan email PIC UU PDP"
            />
          </label>

          <div className="admin-legal-submit-bar">
            <button
              type="button"
              className="button button-outline"
              disabled={busy}
              onClick={() => void handleReset()}
            >
              <RotateCcw size={15} /> Pulihkan Template Baku
            </button>
            <button type="submit" className="button button-primary" disabled={busy}>
              <Check size={16} /> Publikasikan Versi Baru
            </button>
          </div>
        </form>
      )}

      <div style={{ display: 'grid', gap: '10px' }}>
        <h3 style={{ margin: 0, fontSize: '16px' }}>Riwayat Revisi {meta.label}</h3>
        <div className="admin-legal-revisions-wrap">
          <table className="admin-legal-revisions-table">
            <thead>
              <tr>
                <th>Versi</th>
                <th>Waktu Publikasi</th>
                <th>Dipublikasikan Oleh</th>
                <th>Catatan Perubahan</th>
              </tr>
            </thead>
            <tbody>
              {currentDoc.revisions.length ? (
                currentDoc.revisions.map((rev) => (
                  <tr key={rev.id}>
                    <td>
                      <strong>{rev.version.toUpperCase()}</strong>
                      {rev.version === currentDoc.activeVersion && (
                        <span
                          style={{
                            marginLeft: '8px',
                            padding: '2px 6px',
                            fontSize: '10px',
                            fontWeight: 700,
                            background: '#0f172a',
                            color: '#ffffff',
                          }}
                        >
                          AKTIF
                        </span>
                      )}
                    </td>
                    <td>{localDateTime(rev.publishedAt, timezone)}</td>
                    <td>{rev.publishedByName ?? 'Sistem'}</td>
                    <td>{rev.changeNote || '-'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4}>Belum ada riwayat revisi tersimpan.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
