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

  function appendMedia(asset: MediaAsset) {
    setMedia((current) => [asset, ...current.filter((item) => item.id !== asset.id)])
  }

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
      const target = index + offset
      if (target < 0 || target >= sections.length) return
      const [item] = sections.splice(index, 1)
      sections.splice(target, 0, item)
    })
  }

  async function saveDraftOnly(): Promise<SiteDraft | null> {
    if (!draft) return null
    setBusy(true)
    try {
      const result = await api<SiteDraft>('/admin/site', {
        method: 'PUT',
        body: { expectedVersion: draft.draftVersion, document: draft.document },
      })
      setDraft(result)
      setDirty(false)
      show('Draf tersimpan. Klik Pratinjau untuk melihat tampilan atau Terbitkan agar tayang ke publik.')
      setMedia(await api<MediaAsset[]>('/admin/media'))
      return result
    } catch (error) {
      show(errorMessage(error))
      return null
    } finally {
      setBusy(false)
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await saveDraftOnly()
  }

  async function publish() {
    if (!draft) return
    const hasUnpublished = dirty || draft.draftVersion !== draft.publishedVersion
    if (!hasUnpublished) return

    const ok = await confirm({
      title: dirty ? 'Simpan dan terbitkan situs sekarang?' : 'Terbitkan seluruh draf situs?',
      description:
        'Semua perubahan pada identitas studio, halaman publik, kontak, dan galeri akan langsung terlihat oleh pengunjung situs.',
      confirmLabel: dirty ? 'Simpan & Terbitkan' : 'Terbitkan situs',
    })
    if (!ok) return

    setBusy(true)
    try {
      let currentDraft = draft
      if (dirty) {
        currentDraft = await api<SiteDraft>('/admin/site', {
          method: 'PUT',
          body: { expectedVersion: draft.draftVersion, document: draft.document },
        })
        setDraft(currentDraft)
        setDirty(false)
      }
      const published = await api<SiteDraft>('/admin/site/publish', {
        method: 'POST',
        body: { expectedVersion: currentDraft.draftVersion },
      })
      setDraft(published)
      setDirty(false)
      setMedia(await api<MediaAsset[]>('/admin/media'))
      onChanged()
      show('Perubahan berhasil disimpan dan langsung tayang di situs publik.')
    } catch (error) {
      show(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function discardChanges() {
    if (!dirty) return
    const ok = await confirm({
      title: 'Batalkan perubahan yang belum disimpan?',
      description: 'Seluruh isian yang baru diubah akan dikembalikan ke versi draf terakhir yang tersimpan.',
      confirmLabel: 'Batalkan perubahan',
      tone: 'danger',
    })
    if (!ok) return
    setBusy(true)
    try {
      await load()
      show('Perubahan yang belum disimpan telah dibatalkan.')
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
    appendMedia,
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
    saveDraftOnly,
    publish,
    discardChanges,
  }
}
