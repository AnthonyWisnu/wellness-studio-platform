import type { ReactNode } from 'react'
import './AdminShared.css'

type AdminPageHeaderProps = {
  title?: string
  description?: string
  actions?: ReactNode
}

export function AdminPageHeader({ title, description, actions }: AdminPageHeaderProps) {
  return (
    <div className="admin-shared-header">
      <div className="admin-shared-header-copy">
        {title && <h2>{title}</h2>}
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="admin-shared-header-actions">{actions}</div>}
    </div>
  )
}
