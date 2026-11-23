import { Check, ExternalLink, RotateCcw, Save } from 'lucide-react'
import { useConfirm } from '../../shared/confirm-context'
import { errorMessage } from '../../shared/errors'
import { MembershipComparisonEditor } from './package-benefits/MembershipComparisonEditor'
import { usePackageBenefits } from './package-benefits/usePackageBenefits'

type Props = { show: (message: string) => void; onPublished: () => void }

export function PackageBenefits({ show, onPublished }: Props) {
  const confirm = useConfirm()
  const state = usePackageBenefits(show, onPublished)
  const hasUnpublished = Boolean(
    state.draft && state.draft.draftVersion !== state.draft.publishedVersion,
  )

  return (
    <section className="panel package-benefits-editor">
      <div className="package-benefits-head">
        <div>
          <span className="eyebrow">TAMPILAN HALAMAN MEMBERSHIP</span>
          <h2>Perbandingan &amp; Manfaat Membership</h2>
          <p>
            Atur judul, deskripsi, dan daftar poin pada kartu <strong>Kelas Satuan</strong> dan{' '}
            <strong>Membership Studio</strong>. Angka kuota bulanan dan jendela hari booking tetap
            mengikuti pengaturan di Aturan Studio secara otomatis.
          </p>
        </div>
        <div className="package-benefits-head-right">
          {state.draft && (
            <span
              className={`tag ${
                state.dirty ? 'tag-gold' : hasUnpublished ? 'tag-blue' : 'tag-green'
              }`}
            >
              {state.dirty
                ? 'Perubahan belum disimpan'
                : hasUnpublished
                  ? 'Draf belum terbit'
                  : 'Sudah terbit'}
            </span>
          )}
          <a
            className="button button-outline"
            href="/membership"
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={14} /> Lihat Halaman Membership
          </a>
        </div>
      </div>

      {state.loadError && (
        <div role="alert" className="package-benefits-conflict">
          Draf perbandingan gagal dimuat.{' '}
          <button
            type="button"
            className="button button-outline"
            onClick={() => void state.load().catch(() => state.setLoadError(true))}
          >
            Coba lagi
          </button>
        </div>
      )}
      {!state.draft && !state.loadError && <p role="status">Memuat pengaturan tampilan membership...</p>}

      {state.draft && state.section && (
        <>
          {state.conflict && (
            <div role="alert" className="package-benefits-conflict">
              Draf situs berubah dari tab lain. Muat ulang agar tidak menimpa perubahan terbaru.{' '}
              <button
                type="button"
                className="button button-outline"
                onClick={() => void state.load().catch((error) => show(errorMessage(error)))}
              >
                Muat ulang draf
              </button>
            </div>
          )}

          <form
            className="live-form"
            onSubmit={(event) => {
              event.preventDefault()
              void state.saveAndPublish()
            }}
          >
            <MembershipComparisonEditor
              section={state.section}
              onChange={state.changeSection}
            />

            <div className="package-benefits-footer">
              <button
                type="submit"
                className="button button-create"
                disabled={state.busy || state.conflict || (!state.dirty && !hasUnpublished)}
              >
                <Check size={15} /> Simpan &amp; Terbitkan
              </button>
              <button
                type="button"
                className="button button-outline"
                disabled={state.busy || !state.dirty || state.conflict}
                onClick={() => void state.saveDraft()}
              >
                <Save size={15} /> Simpan Draf
              </button>
              {state.dirty && (
                <button
                  type="button"
                  className="button button-text"
                  disabled={state.busy}
                  onClick={() => {
                    void confirm({
                      title: 'Batalkan perubahan yang belum disimpan?',
                      description: 'Seluruh perubahan draf perbandingan membership yang belum disimpan akan dikembalikan.',
                      confirmLabel: 'Batalkan perubahan',
                      tone: 'danger',
                    }).then((ok) => {
                      if (ok) void state.load()
                    })
                  }}
                >
                  <RotateCcw size={14} aria-hidden="true" /> Batalkan Perubahan
                </button>
              )}
            </div>
          </form>
        </>
      )}
    </section>
  )
}
