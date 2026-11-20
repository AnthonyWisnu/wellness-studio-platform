import { MediaManager } from './MediaManager'
import { SiteContactForm } from './SiteContactForm'
import { SitePagesTab } from './SitePagesTab'
import { SiteProfileForm } from './SiteProfileForm'
import { useSiteEditor } from './useSiteEditor'
import './SiteEditor.css'

type Props = { show: (message: string) => void; onChanged: () => void }

export function SiteEditor({ show, onChanged }: Props) {
  const editor = useSiteEditor(show, onChanged)
  if (!editor.draft) return <p>Memuat editor situs...</p>

  const { draft } = editor
  const document = draft.document

  return (
    <section className="admin-workspace site-editor">
      <div className="site-editor-toolbar">
        <span
          className={
            editor.dirty || draft.draftVersion !== draft.publishedVersion
              ? 'site-status-draft'
              : 'site-status-live'
          }
        >
          {editor.dirty
            ? 'Perubahan belum disimpan'
            : draft.draftVersion !== draft.publishedVersion
              ? 'Draf belum terbit'
              : 'Semua perubahan sudah terbit'}
        </span>
        <button
          type="button"
          className="button button-outline"
          disabled={editor.dirty}
          onClick={() => window.open('/?preview=1', '_blank', 'noopener,noreferrer')}
        >
          Pratinjau draf
        </button>
        <button
          type="button"
          className="button button-primary"
          disabled={editor.busy || editor.dirty || draft.draftVersion === draft.publishedVersion}
          onClick={() => void editor.publish()}
        >
          Terbitkan situs
        </button>
      </div>

      {editor.emptySections.length > 0 && (
        <p className="site-editor-empty-notice">
          Blok aktif yang belum berisi konten akan disembunyikan dari situs: {editor.emptySections.join(', ')}.
        </p>
      )}

      <div className="filter-list site-editor-tabs">
        {(
          [
            ['profile', 'Profil & galeri'],
            ['pages', 'Halaman'],
            ['contact', 'Kontak & footer'],
            ['media', 'Pustaka gambar'],
          ] as const
        ).map(([key, label]) => (
          <button
            type="button"
            key={key}
            className={editor.tab === key ? 'selected' : ''}
            onClick={() => editor.setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {editor.tab === 'media' ? (
        <MediaManager media={editor.media} setMedia={editor.setMedia} document={document} show={show} />
      ) : (
        <form className="site-editor-form" onSubmit={(event) => void editor.save(event)}>
          {editor.tab === 'profile' && (
            <SiteProfileForm document={document} media={editor.media} setProfile={editor.setProfile} />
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
            />
          )}
          {editor.tab === 'contact' && (
            <SiteContactForm document={document} setContact={editor.setContact} change={editor.change} />
          )}
          <button className="button button-primary site-save" disabled={editor.busy || !editor.dirty}>
            Simpan draf
          </button>
        </form>
      )}
    </section>
  )
}
