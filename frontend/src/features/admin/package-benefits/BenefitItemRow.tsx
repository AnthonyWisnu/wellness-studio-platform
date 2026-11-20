import type { SiteItem } from '../../../shared/api'

type Props = {
  item: SiteItem
  index: number
  total: number
  onChangeTitle: (value: string) => void
  onChangeBody: (value: string) => void
  onMoveUp: () => void
  onMoveDown: () => void
  onRemove: () => void
}

export function BenefitItemRow({
  item,
  index,
  total,
  onChangeTitle,
  onChangeBody,
  onMoveUp,
  onMoveDown,
  onRemove,
}: Props) {
  return (
    <div className="package-benefit-row">
      <label>
        Judul manfaat{' '}
        <input
          required
          maxLength={160}
          value={item.title}
          onChange={(event) => onChangeTitle(event.target.value)}
        />
      </label>
      <label>
        Penjelasan{' '}
        <textarea
          rows={2}
          maxLength={1000}
          value={item.body}
          onChange={(event) => onChangeBody(event.target.value)}
        />
      </label>
      <div className="admin-form-actions">
        <button type="button" className="button button-outline" disabled={index === 0} onClick={onMoveUp}>
          Naik
        </button>
        <button
          type="button"
          className="button button-outline"
          disabled={index === total - 1}
          onClick={onMoveDown}
        >
          Turun
        </button>
        <button type="button" className="button button-text live-danger" onClick={onRemove}>
          Hapus
        </button>
      </div>
    </div>
  )
}
