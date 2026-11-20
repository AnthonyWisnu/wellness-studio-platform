import { errorMessage } from '../../shared/errors'
import { BenefitItemRow } from './package-benefits/BenefitItemRow'
import { emptyBenefitItem, usePackageBenefits } from './package-benefits/usePackageBenefits'

type Props = { show: (message: string) => void; onPublished: () => void }

export function PackageBenefits({ show, onPublished }: Props) {
  const state = usePackageBenefits(show, onPublished)

  return (
    <section className="panel package-benefits-editor">
      <div className="admin-workspace-head">
        <div>
          <span className="eyebrow">MANFAAT BERSAMA</span>
          <h2>Manfaat membership</h2>
          <p>
            Daftar ini berlaku untuk semua durasi paket. Tulis hanya manfaat yang sudah didukung sistem; hak kelas dan
            jatah tetap dihitung oleh API.
          </p>
        </div>
      </div>

      {state.loadError && (
        <div role="alert">
          Draf gagal dimuat.{' '}
          <button
            className="button button-outline"
            onClick={() => void state.load().catch(() => state.setLoadError(true))}
          >
            Coba lagi
          </button>
        </div>
      )}
      {!state.draft && !state.loadError && <p role="status">Memuat draf manfaat...</p>}

      {state.draft && (
        <>
          <p className="package-benefits-status">
            {state.dirty
              ? 'Perubahan belum disimpan'
              : state.draft.draftVersion === state.draft.publishedVersion
                ? 'Sudah terbit'
                : 'Draf belum terbit'}
          </p>
          {state.conflict && (
            <div role="alert" className="package-benefits-conflict">
              Draf situs berubah dari halaman lain. Muat ulang untuk melihat versi terbaru sebelum mengedit lagi.{' '}
              <button
                className="button button-outline"
                onClick={() => void state.load().catch((error) => show(errorMessage(error)))}
              >
                Muat ulang draf
              </button>
            </div>
          )}
          <form onSubmit={(event) => void state.save(event)} className="live-form">
            {state.items.map((item, index) => (
              <BenefitItemRow
                key={index}
                item={item}
                index={index}
                total={state.items.length}
                onChangeTitle={(title) =>
                  state.change(state.items.map((entry, at) => (at === index ? { ...entry, title } : entry)))
                }
                onChangeBody={(body) =>
                  state.change(state.items.map((entry, at) => (at === index ? { ...entry, body } : entry)))
                }
                onMoveUp={() => state.swap(index - 1, index)}
                onMoveDown={() => state.swap(index, index + 1)}
                onRemove={() => state.change(state.items.filter((_, at) => at !== index))}
              />
            ))}
            <div className="admin-form-actions">
              <button
                type="button"
                className="button button-outline"
                disabled={state.items.length >= 12}
                onClick={() => state.change([...state.items, emptyBenefitItem()])}
              >
                Tambah manfaat
              </button>
              <button className="button button-primary" disabled={state.busy || !state.dirty || state.conflict}>
                Simpan draf
              </button>
            </div>
          </form>
          <div className="admin-form-actions package-benefits-actions">
            <button
              type="button"
              className="button button-outline"
              disabled={state.dirty}
              onClick={() => window.open('/membership?preview=1', '_blank', 'noopener,noreferrer')}
            >
              Pratinjau draf
            </button>
            <button
              type="button"
              className="button button-primary"
              disabled={
                state.busy ||
                state.dirty ||
                state.conflict ||
                state.draft.draftVersion === state.draft.publishedVersion
              }
              onClick={() => void state.publish()}
            >
              Terbitkan seluruh draf situs
            </button>
          </div>
        </>
      )}
    </section>
  )
}
