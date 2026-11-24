import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { formatThousand } from '../format'

type Props = {
  value: number
  onChange: (next: number) => void
  min?: number
  max?: number
  required?: boolean
  disabled?: boolean
  placeholder?: string
  id?: string
  name?: string
  emptyWhenZero?: boolean
  'aria-label'?: string
}

function countDigitsBefore(text: string, caretIndex: number): number {
  let count = 0
  for (let i = 0; i < Math.min(caretIndex, text.length); i++) {
    if (text[i] >= '0' && text[i] <= '9') count++
  }
  return count
}

function caretIndexForDigitCount(formatted: string, targetDigits: number): number {
  if (targetDigits <= 0) return 0
  let count = 0
  for (let i = 0; i < formatted.length; i++) {
    if (formatted[i] >= '0' && formatted[i] <= '9') {
      count++
      if (count >= targetDigits) return i + 1
    }
  }
  return formatted.length
}

/** Input angka Rupiah berpemisah ribuan titik (`300.000`) yang menjaga nilai state tetap integer bersih. */
export function CurrencyInput({
  value,
  onChange,
  min,
  max,
  required,
  disabled,
  placeholder = '0',
  id,
  name,
  emptyWhenZero = false,
  'aria-label': ariaLabel,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const pendingDigitsRef = useRef<number | null>(null)
  const [cleared, setCleared] = useState(() => emptyWhenZero && value === 0)

  const numericValue = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0

  useEffect(() => {
    if (numericValue > 0 || !emptyWhenZero) {
      if (numericValue > 0) setCleared(false)
    } else {
      setCleared(true)
    }
  }, [numericValue, emptyWhenZero])

  const displayValue = cleared || (emptyWhenZero && numericValue === 0) ? '' : formatThousand(numericValue)

  useLayoutEffect(() => {
    const targetDigits = pendingDigitsRef.current
    const el = inputRef.current
    if (targetDigits === null || !el || document.activeElement !== el) return
    pendingDigitsRef.current = null
    const pos = caretIndexForDigitCount(el.value, targetDigits)
    el.setSelectionRange(pos, pos)
  }, [displayValue])

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    if (cleared || (emptyWhenZero && numericValue === 0)) {
      el.setCustomValidity('')
      return
    }
    if (min !== undefined && numericValue < min) {
      el.setCustomValidity(`Nominal minimal Rp${formatThousand(min)}.`)
      return
    }
    if (max !== undefined && numericValue > max) {
      el.setCustomValidity(`Nominal maksimal Rp${formatThousand(max)}.`)
      return
    }
    el.setCustomValidity('')
  }, [cleared, emptyWhenZero, numericValue, min, max])

  function applyDigits(rawDigits: string, digitsBeforeCursor: number) {
    if (!rawDigits) {
      setCleared(true)
      pendingDigitsRef.current = 0
      onChange(0)
      return
    }
    const parsed = Math.min(Number.MAX_SAFE_INTEGER, Number.parseInt(rawDigits, 10))
    setCleared(false)
    pendingDigitsRef.current = parsed === 0 ? 1 : digitsBeforeCursor
    onChange(parsed)
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const raw = event.target.value
    const caret = event.target.selectionStart ?? raw.length
    const digitsBefore = countDigitsBefore(raw, caret)
    const digitsOnly = raw.replace(/\D/g, '')
    applyDigits(digitsOnly, digitsBefore)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const el = event.currentTarget
    const start = el.selectionStart
    const end = el.selectionEnd
    if (start === null || end === null || start !== end) return

    if (event.key === 'Backspace' && start > 0 && el.value[start - 1] === '.') {
      event.preventDefault()
      const leftDigits = el.value.slice(0, start - 1).replace(/\D/g, '')
      const rightDigits = el.value.slice(start).replace(/\D/g, '')
      if (!leftDigits) return
      const nextDigits = leftDigits.slice(0, -1) + rightDigits
      applyDigits(nextDigits, Math.max(0, leftDigits.length - 1))
    } else if (event.key === 'Delete' && start < el.value.length && el.value[start] === '.') {
      event.preventDefault()
      const leftDigits = el.value.slice(0, start).replace(/\D/g, '')
      const rightDigits = el.value.slice(start + 1).replace(/\D/g, '')
      if (!rightDigits) return
      const nextDigits = leftDigits + rightDigits.slice(1)
      applyDigits(nextDigits, leftDigits.length)
    }
  }

  return (
    <input
      ref={inputRef}
      id={id}
      name={name}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      required={required}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      value={displayValue}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
    />
  )
}
