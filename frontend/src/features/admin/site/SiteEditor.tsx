import {
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Images,
  LayoutTemplate,
  Phone,
  RotateCcw,
  Save,
  Send,
} from 'lucide-react'
import { MediaManager } from './MediaManager'
import { SiteContactForm } from './SiteContactForm'
import { SitePagesTab } from './SitePagesTab'
import { SiteProfileForm } from './SiteProfileForm'
import { useSiteEditor } from './useSiteEditor'
import './SiteEditor.css'

type Props = { show: (message: string) => void; onChanged: () => void }

export function SiteEditor({ show, onChanged }: Props) {
  const editor = useSiteEditor(show, onChanged)
  if (!editor.draft) {
    return (
      <section className="admin-workspace site-editor">
        <div className="panel" style={{ padding: '24px', color: 'var(--color-muted)' }}>
          Memuat pengaturan konten publik...
        </div>
      </section>
    )
  }

  const { draft } = editor
  const document = draft.document
  const hasUnpublished = editor.dirty || draft.draftVersion !== draft.publishedVersion

  return (
    <section className="admin-workspace site-editor">
      <div className="site-editor-sticky-bar">
        <div className="site-status-block">
          <span
            className={`site-status-pill ${
              editor.dirty
                ? 'is-unsaved'
                : draft.draftVersion !== draft.publishedVersion
                  ? 'is-draft'
                  : 'is-live'
            }`}
          >
            {editor.dirty ? (
              <>
                <Clock size={14} /> Ada perubahan belum disimpan
              </>
            ) : draft.draftVersion !== draft.publishedVersion ? (
              <>
                <Clock size={14} /> Draf tersimpan (belum tayang)
              </>
            ) : (
              <>
                <CheckCircle2 size={14} /> Semua perubahan sudah tayang
              </>
            )}
          </span>
          <span className="site-status-hint">
            {editor.dirty
              ? 'Klik "Simpan & Terbitkan" untuk langsung menayangkan perubahan ke pengunjung.'
              : draft.draftVersion !== draft.publishedVersion
                ? 'Periksa lewat Pratinjau lalu klik "Terbitkan Situs" agar terlihat pengunjung.'
                : 'Pengunjung melihat versi terbaru situs Anda saat ini.'}
          </span>
        </div>

        <div className="site-editor-toolbar-actions">
          {editor.dirty && (
            <button
              type="button"
              className="button button-text"
              disabled={editor.busy}
              onClick={() => void editor.discardChanges()}
            >
              <RotateCcw size={15} /> Batalkan
            </button>
          )}
          <button
            type="button"
            className="button button-outline"
            disabled={editor.dirty}
            title={editor.dirty ? 'Simpan draf terlebih dahulu untuk membuka pratinjau' : 'Buka pratinjau draf di tab baru'}
            onClick={() => window.open('/?preview=1', '_blank', 'noopener,noreferrer')}
          >
            <ExternalLink size={15} /> Pratinjau draf
          </button>
          <button
            type="button"
            className="button button-outline"
            disabled={editor.busy || !editor.dirty}
            onClick={() => void editor.saveDraftOnly()}
          >
            <Save size={15} /> Simpan draf
          </button>
          <button
            type="button"
            className="button button-create"
            disabled={editor.busy || !hasUnpublished}
            onClick={() => void editor.publish()}
          >
            <Send size={15} /> {editor.dirty ? 'Simpan & Terbitkan' : 'Terbitkan situs'}
          </button>
        </div>
      </div>

      {editor.emptySections.length > 0 && (
        <p className="site-editor-empty-notice" role="status">
          Info: blok yang belum memiliki isi akan otomatis disembunyikan dari pengunjung ({editor.emptySections.join(', ')}).
        </p>
      )}

      <div className="site-editor-nav" role="tablist" aria-label="Bagian konten publik">
        {(
          [
            ['profile', 'Identitas & Galeri', Building2],
            ['pages', 'Tampilan Halaman', LayoutTemplate],
            ['contact', 'Kontak, Peta & Medsos', Phone],
            ['media', `Pustaka Foto (${editor.media.length})`, Images],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            type="button"
            role="tab"
            aria-selected={editor.tab === key}
            key={key}
            className={`site-nav-tab${editor.tab === key ? ' is-active' : ''}`}
            onClick={() => editor.setTab(key)}
          >
            <Icon size={16} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {editor.tab === 'media' ? (
        <MediaManager media={editor.media} setMedia={editor.setMedia} document={document} show={show} />
      ) : (
        <form className="site-editor-form" onSubmit={(event) => void editor.save(event)}>
          {editor.tab === 'profile' && (
            <SiteProfileForm
              document={document}
              media={editor.media}
              setProfile={editor.setProfile}
              onUploadedMedia={editor.appendMedia}
              show={show}
            />
          )}
          {editor.tab === 'pages' && (
            <SitePagesTab
              document={document}
              page={editor.page}
              media={editor.media}
              classes={editor.classes}
              packages={editor.packages}
              onSelectPage={editor.setPage}
              onChangeSection={editor.changeSection}
              onMoveSection={editor.moveSection}
              onUploadedMedia={editor.appendMedia}
              show={show}
            />
          )}
          {editor.tab === 'contact' && (
            <SiteContactForm document={document} setContact={editor.setContact} change={editor.change} />
          )}

          <div className="site-bottom-savebar">
            <span>
              {editor.dirty
                ? 'Sudah selesai mengedit? Simpan sebagai draf atau langsung terbitkan ke situs.'
                : 'Semua isian pada tab ini sudah tersimpan.'}
            </span>
            <div className="site-bottom-savebar-btns">
              <button
                type="submit"
                className="button button-outline"
                disabled={editor.busy || !editor.dirty}
              >
                <Save size={15} /> Simpan draf
              </button>
              <button
                type="button"
                className="button button-create"
                disabled={editor.busy || !hasUnpublished}
                onClick={() => void editor.publish()}
              >
                <Send size={15} /> {editor.dirty ? 'Simpan & Terbitkan' : 'Terbitkan situs'}
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  )
}
