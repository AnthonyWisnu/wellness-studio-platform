import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  api,
  type MediaAsset,
  type PublicClassType,
  type SiteDocument,
  type SiteDraft,
  type SitePageKey,
  type SiteSection,
} from '../../../shared/api'
import { sitePageNames, siteSectionNames } from '../../../shared/types/site'
import { errorMessage } from '../../../shared/errors'
import { useConfirm } from '../../../shared/confirm-context'

export type PackageOption = { id: string; duration_months: number; active: boolean }
export type SiteEditorTab = 'profile' | 'pages' | 'contact' | 'media'

export function useSiteEditor(show: (message: string) => void, onChanged: () => void) {
  const confirm = useConfirm()
  const [draft, setDraft] = useState<SiteDraft | null>(null)
  const [media, setMedia] = useState<MediaAsset[]>([])
  const [classes, setClasses] = useState<PublicClassType[]>([])
  const [packages, setPackages] = useState<PackageOption[]>([])
  const [tab, setTab] = useState<SiteEditorTab>('profile')
  const [page, setPage] = useState<SitePageKey>('home')
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [nextDraft, nextMedia, nextClasses, nextPackages] = await Promise.all([
      api<SiteDraft>('/admin/site'),
      api<MediaAsset[]>('/admin/media'),
      api<PublicClassType[]>('/public/class-types'),
      api<PackageOption[]>('/admin/package-options'),
    ])
    setDraft(nextDraft)
    setMedia(nextMedia)
    setClasses(nextClasses)
    setPackages(nextPackages)
    setDirty(false)
  }, [])

  useEffect(() => {
    void load().catch((error) => show(errorMessage(error)))
  }, [load, show])

  function change(update: (document: SiteDocument) => void) {
    setDraft((current) => {
      if (!current) return current
      const document = structuredClone(current.document)
      update(document)
      return { ...current, document }
    })
    setDirty(true)
  }

  function setProfile<K extends keyof SiteDocument['profile']>(key: K, value: SiteDocument['profile'][K]) {
    change((doc) => {
      doc.profile[key] = value
    })
  }

  function setContact<K extends keyof SiteDocument['contact']>(key: K, value: SiteDocument['contact'][K]) {
    change((doc) => {
      doc.contact[key] = value
    })
  }

  function changeSection(index: number, section: SiteSection) {
    change((doc) => {
      doc.pages[page][index] = section
    })
  }

  function moveSection(index: number, offset: number) {
    change((doc) => {
      const sections = doc.pages[page]
      const [item] = sections.splice(index, 1)
      sections.splice(index + offset, 0, item)
    })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return
    setBusy(true)
    try {
      const result = await api<SiteDraft>('/admin/site', {
        method: 'PUT',
        body: { expectedVersion: draft.draftVersion, document: draft.document },
      })
      setDraft(result)
      setDirty(false)
      show('Draf tersimpan. Perubahan belum tampil untuk pengunjung.')
      setMedia(await api<MediaAsset[]>('/admin/media'))
    } catch (error) {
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
        description: 'Semua isi draf akan terlihat oleh pengunjung setelah diterbitkan.',
        confirmLabel: 'Terbitkan situs',
      }))
    ) {
      return
    }
    setBusy(true)
    try {
      const result = await api<SiteDraft>('/admin/site/publish', {
        method: 'POST',
        body: { expectedVersion: draft.draftVersion },
      })
      setDraft(result)
      onChanged()
      show('Versi situs terbaru sudah terbit.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const emptySections = draft
    ? (Object.entries(draft.document.pages) as [SitePageKey, SiteSection[]][]).flatMap(
        ([pageKey, sections]) =>
          sections
            .filter(
              (section) =>
                section.visible &&
                ((['features', 'testimonials', 'faq'].includes(section.type) && !section.items.length) ||
                  (section.type === 'gallery' && !draft.document.profile.galleryMediaIds.length)),
            )
            .map((section) => `${sitePageNames[pageKey]}: ${siteSectionNames[section.type]}`),
      )
    : []

  return {
    draft,
    media,
    setMedia,
    classes,
    packages,
    tab,
    setTab,
    page,
    setPage,
    dirty,
    busy,
    emptySections,
    change,
    setProfile,
    setContact,
    changeSection,
    moveSection,
    save,
    publish,
  }
}
