import { useCallback, useEffect, useRef, useState } from 'react'
import {
  api,
  type Packages,
  type PublicClassType,
  type Session,
  type SiteDocument,
  type Studio,
} from '../shared/api'
import { errorMessage } from '../shared/errors'

export function usePublicCatalog(show: (text: string) => void) {
  const [studio, setStudio] = useState<Studio | null>(null)
  const [site, setSite] = useState<SiteDocument | null>(null)
  const [classTypes, setClassTypes] = useState<PublicClassType[]>([])
  const [packages, setPackages] = useState<Packages | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [siteStatus, setSiteStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [packagesStatus, setPackagesStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [sessionsStatus, setSessionsStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const sessionRequest = useRef(0)

  const loadSessions = useCallback(async () => {
    const request = ++sessionRequest.current
    setSessionsStatus('loading')
    try {
      const all: Session[] = []
      for (let page = 1; ; page++) {
        const batch = await api<Session[]>(`/public/sessions?limit=100&page=${page}`)
        if (request !== sessionRequest.current) return
        all.push(...batch)
        if (batch.length < 100) break
      }
      setSessions(all)
      setSessionsStatus('ready')
    } catch (error) {
      if (request !== sessionRequest.current) return
      setSessionsStatus('error')
      throw error
    }
  }, [])

  const loadPackages = useCallback(async () => {
    setPackagesStatus('loading')
    try {
      setPackages(await api<Packages>('/public/packages'))
      setPackagesStatus('ready')
    } catch (error) {
      setPackagesStatus('error')
      throw error
    }
  }, [])

  useEffect(() => {
    let active = true
    const preview = new URLSearchParams(window.location.search).has('preview')
    void api<Studio>('/public/studio')
      .then((value) => {
        if (active) setStudio(value)
      })
      .catch((error) => {
        if (active) show(errorMessage(error))
      })
    void loadPackages().catch((error) => {
      if (active) show(errorMessage(error))
    })
    void api<PublicClassType[]>('/public/class-types')
      .then((value) => {
        if (active) setClassTypes(value)
      })
      .catch((error) => {
        if (active) show(errorMessage(error))
      })
    void api<SiteDocument>(preview ? '/admin/site/preview' : '/public/site')
      .then((value) => {
        if (active) {
          setSite(value)
          setSiteStatus('ready')
        }
      })
      .catch((error) => {
        if (active) {
          setSiteStatus('error')
          show(errorMessage(error))
        }
      })
    return () => {
      active = false
    }
  }, [show, loadPackages])

  return {
    studio,
    setStudio,
    site,
    setSite,
    classTypes,
    packages,
    setPackages,
    sessions,
    siteStatus,
    packagesStatus,
    sessionsStatus,
    loadSessions,
    loadPackages,
  }
}
