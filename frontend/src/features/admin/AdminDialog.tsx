import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { lockBodyScroll, trapFocusInContainer } from '../../shared/useAccessibleModal'

export function AdminDialog({
  open,
  title,
  description,
  onClose,
  children,
  wide = false,
}: {
  open: boolean
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const titleId = `admin-dialog-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    let releaseScrollLock: (() => void) | undefined
    if (open) {
      releaseScrollLock = lockBodyScroll()
      if (!element.open) {
        previousFocus.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null
        element.showModal()
      }
    } else if (element.open) {
      element.close()
    }
    return () => {
      releaseScrollLock?.()
    }
  }, [open])

  function handleClose() {
    onClose()
    const target = previousFocus.current
    previousFocus.current = null
    if (target && target.isConnected && target !== document.body) {
      window.setTimeout(() => target.focus(), 0)
    }
  }

  return (
    <dialog
      ref={dialog}
      className={`admin-dialog${wide ? ' admin-dialog-wide' : ''}`}
      aria-labelledby={titleId}
      onClose={handleClose}
      onKeyDown={(event) => trapFocusInContainer(event.currentTarget, event.nativeEvent)}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="admin-dialog-head">
        <div>
          <h3 id={titleId}>{title}</h3>
          {description && <p>{description}</p>}
        </div>
        <button className="admin-dialog-close" type="button" aria-label="Tutup" onClick={onClose}>
          <X size={19} />
        </button>
      </div>
      <div className="admin-dialog-body">{children}</div>
    </dialog>
  )
}
