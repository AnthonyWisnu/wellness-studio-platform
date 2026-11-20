import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError, api, type SiteDraft, type SiteItem } from '../../../shared/api'
import { useConfirm } from '../../../shared/confirm-context'
import { errorMessage } from '../../../shared/errors'

export const emptyBenefitItem = (): SiteItem => ({ title: '', body: '', caption: '', mediaId: null })

export function usePackageBenefits(show: (message: string) => void, onPublished: () => void) {
  const confirm = useConfirm()
  const [draft, setDraft] = useState<SiteDraft | null>(null)
  const [items, setItems] = useState<SiteItem[]>([])
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [loadError, setLoadError] = useState(false)

  const load = useCallback(async () => {
    const next = await api<SiteDraft>('/admin/site')
    setDraft(next)
    setItems(next.document.pages.membership.find((section) => section.type === 'features')?.items ?? [])
    setDirty(false); setConflict(false); setLoadError(false)
  }, [])

  useEffect(() => {
    void load().catch(() => setLoadError(true))
  }, [load])

  function change(next: SiteItem[]) {
    setItems(next)
    setDirty(true)
  }

  function swap(a: number, b: number) {
    const next = [...items]
    ;[next[a], next[b]] = [next[b], next[a]]
    change(next)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return
    setBusy(true)
    try {
      const document = structuredClone(draft.document)
      const section = document.pages.membership.find((entry) => entry.type === 'features')
      if (!section) throw new Error('Blok manfaat Membership tidak tersedia.')
      section.items = items.map((item) => ({ ...item, title: item.title.trim(), body: item.body.trim() }))
      const next = await api<SiteDraft>('/admin/site', {
        method: 'PUT',
        body: { expectedVersion: draft.draftVersion, document },
      })
      setDraft(next); setItems(section.items); setDirty(false)
      show('Draf manfaat tersimpan. Publik belum berubah.')
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setConflict(true)
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function publish() {
    if (!draft || dirty) return
    if (
      !(await confirm({
        title: 'Terbitkan seluruh situs?',
        description: 'Semua isi draf, termasuk halaman lain dan manfaat Membership, akan terlihat oleh pengunjung.',
        confirmLabel: 'Terbitkan situs',
      }))
    ) {
      return
    }
    setBusy(true)
    try {
      setDraft(
        await api<SiteDraft>('/admin/site/publish', {
          method: 'POST',
          body: { expectedVersion: draft.draftVersion },
        }),
      )
      onPublished()
      show('Seluruh draf situs telah terbit.')
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setConflict(true)
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return { draft, items, dirty, busy, conflict, loadError, setLoadError, load, change, swap, save, publish }
}
