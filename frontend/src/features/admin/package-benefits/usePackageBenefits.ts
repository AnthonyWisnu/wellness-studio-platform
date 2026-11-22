import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError, api, type SiteDraft, type SiteSection } from '../../../shared/api'
import { errorMessage } from '../../../shared/errors'

export function usePackageBenefits(show: (message: string) => void, onPublished: () => void) {
  const [draft, setDraft] = useState<SiteDraft | null>(null)
  const [section, setSection] = useState<SiteSection | null>(null)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [loadError, setLoadError] = useState(false)

  const load = useCallback(async () => {
    const next = await api<SiteDraft>('/admin/site')
    const found = next.document.pages.membership.find((entry) => entry.type === 'features') ?? null
    setDraft(next)
    setSection(found ? structuredClone(found) : null)
    setDirty(false)
    setConflict(false)
    setLoadError(false)
  }, [])

  useEffect(() => {
    void load().catch(() => setLoadError(true))
  }, [load])

  function changeSection(next: SiteSection) {
    setSection(next)
    setDirty(true)
  }

  async function saveInternal(publishImmediately: boolean) {
    if (!draft || !section) return
    setBusy(true)
    try {
      const document = structuredClone(draft.document)
      const idx = document.pages.membership.findIndex((entry) => entry.type === 'features')
      if (idx < 0) throw new Error('Blok manfaat Membership tidak tersedia.')
      document.pages.membership[idx] = {
        ...section,
        title: section.title.trim() || 'Pilih Ritme Latihan',
        body: section.body.trim(),
        label: section.label.trim(),
        link: section.link.trim(),
        items: section.items
          .map((item) => ({
            ...item,
            title: item.title.trim(),
            body: item.body.trim(),
          }))
          .filter((item) => item.title.length > 0),
      }
      const saved = await api<SiteDraft>('/admin/site', {
        method: 'PUT',
        body: { expectedVersion: draft.draftVersion, document },
      })
      if (publishImmediately) {
        const published = await api<SiteDraft>('/admin/site/publish', {
          method: 'POST',
          body: { expectedVersion: saved.draftVersion },
        })
        const updated = published.document.pages.membership.find((entry) => entry.type === 'features') ?? null
        setDraft(published)
        setSection(updated ? structuredClone(updated) : null)
        setDirty(false)
        onPublished()
        show('Perbandingan dan manfaat membership berhasil disimpan dan diterbitkan ke situs publik.')
      } else {
        const updated = saved.document.pages.membership.find((entry) => entry.type === 'features') ?? null
        setDraft(saved)
        setSection(updated ? structuredClone(updated) : null)
        setDirty(false)
        show('Draf perbandingan dan manfaat tersimpan.')
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setConflict(true)
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  function saveDraft(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    return saveInternal(false)
  }

  function saveAndPublish() {
    return saveInternal(true)
  }

  return {
    draft,
    section,
    dirty,
    busy,
    conflict,
    loadError,
    setLoadError,
    load,
    changeSection,
    saveDraft,
    saveAndPublish,
  }
}
