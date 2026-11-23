import type { ReactNode } from 'react'
import './AdminShared.css'

export type AdminTabItem<T extends string = string> = {
  id: T
  label: string
  count?: number
  icon?: ReactNode
}

type AdminTabBarProps<T extends string> = {
  items: AdminTabItem<T>[]
  activeId: T
  ariaLabel: string
  onChange: (id: T) => void
  compact?: boolean
}

export function AdminTabBar<T extends string>({
  items,
  activeId,
  ariaLabel,
  onChange,
  compact = false,
}: AdminTabBarProps<T>) {
  return (
    <div
      className={`admin-tab-bar${compact ? ' is-compact' : ''}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      {items.map((item) => {
        const selected = item.id === activeId
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            className={`admin-tab-item${selected ? ' is-active' : ''}`}
            onClick={() => onChange(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span className="admin-tab-count">{item.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
