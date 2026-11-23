import type { ReactNode } from 'react'
import './AdminShared.css'

type AdminStateBoxProps = {
  variant: 'loading' | 'empty' | 'error'
  message: string
  action?: ReactNode
}

export function AdminStateBox({ variant, message, action }: AdminStateBoxProps) {
  if (variant === 'loading') {
    return (
      <div className="panel admin-state-box is-loading" role="status" aria-live="polite">
        <div className="admin-skeleton-line is-wide" />
        <div className="admin-skeleton-line" />
        <p>{message}</p>
      </div>
    )
  }

  return (
    <div
      className={`panel admin-state-box${variant === 'error' ? ' is-error' : ''}`}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <p>{message}</p>
      {action && <div className="admin-state-action">{action}</div>}
    </div>
  )
}
