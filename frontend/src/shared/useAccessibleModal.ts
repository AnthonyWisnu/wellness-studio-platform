import { useEffect, useRef, type RefObject } from 'react'

let bodyScrollLockCount = 0
let savedBodyOverflow = ''
let savedBodyPaddingRight = ''

/** Mengunci scroll halaman latar belakang secara reference-counted agar modal tidak memicu scroll chaining atau lompatan layout. */
export function lockBodyScroll(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => undefined
  }
  if (bodyScrollLockCount === 0) {
    savedBodyOverflow = document.body.style.overflow
    savedBodyPaddingRight = document.body.style.paddingRight
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`
    }
  }
  bodyScrollLockCount += 1

  let released = false
  return () => {
    if (released) return
    released = true
    bodyScrollLockCount = Math.max(0, bodyScrollLockCount - 1)
    if (bodyScrollLockCount === 0) {
      document.body.style.overflow = savedBodyOverflow
      document.body.style.paddingRight = savedBodyPaddingRight
    }
  }
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      element.getAttribute('aria-hidden') !== 'true' &&
      (element.offsetParent !== null || element.getClientRects().length > 0),
  )
}

/** Memeriksa dan memerangkap navigasi Tab / Shift+Tab agar tetap berputar di dalam dialog. */
export function trapFocusInContainer(container: HTMLElement, event: KeyboardEvent): void {
  if (event.key !== 'Tab') return
  const focusable = getFocusableElements(container)
  if (!focusable.length) {
    event.preventDefault()
    container.focus()
    return
  }
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  const active = document.activeElement
  if (!container.contains(active) || active === container) {
    event.preventDefault()
    ;(event.shiftKey ? last : first).focus()
  } else if (event.shiftKey && active === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first.focus()
  }
}

/**
 * Mengelola fokus awal ke dalam dialog, jebakan fokus Tab/Shift+Tab, penutupan via Escape,
 * serta pemulihan fokus ke elemen pemicu ketika modal ditutup.
 */
export function useAccessibleModal({
  open,
  onClose,
  containerRef,
}: {
  open: boolean
  onClose: () => void
  containerRef: RefObject<HTMLElement | null>
}) {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    const releaseScrollLock = lockBodyScroll()
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const container = containerRef.current
    if (container) {
      const preferred =
        container.querySelector<HTMLElement>('[data-autofocus]') ??
        getFocusableElements(container)[0] ??
        container
      preferred.focus()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onCloseRef.current()
        return
      }
      if (containerRef.current) {
        trapFocusInContainer(containerRef.current, event)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      releaseScrollLock()
      if (previousFocus && previousFocus.isConnected && previousFocus !== document.body) {
        previousFocus.focus()
      }
    }
  }, [open, containerRef])
}
