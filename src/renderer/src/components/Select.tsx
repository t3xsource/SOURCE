import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import clsx from 'clsx'

export interface SelectOption {
  value: string
  label: string
  /** Optional second line, e.g. “Latest” or “Pre-release”. */
  hint?: string | null
}

interface SelectProps {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  id?: string
  ariaLabel?: string
  className?: string
  style?: CSSProperties
  disabled?: boolean
}

interface Placement {
  left: number
  top: number
  width: number
  maxHeight: number
}

/**
 * A drop-down that matches the rest of the interface instead of the operating
 * system's own control. The list is rendered in a portal so it is never clipped
 * by the glass surfaces it lives inside.
 */
export function Select({ value, options, onChange, id, ariaLabel, className, style, disabled }: SelectProps) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [placement, setPlacement] = useState<Placement | null>(null)

  const current = options.find((option) => option.value === value) ?? null

  const place = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    const gap = 6
    const margin = 12
    const spaceBelow = window.innerHeight - rect.bottom - gap - margin
    const spaceAbove = rect.top - gap - margin
    const below = spaceBelow >= spaceAbove
    const maxHeight = Math.min(320, Math.max(140, below ? spaceBelow : spaceAbove))
    setPlacement({
      left: rect.left,
      width: rect.width,
      top: below ? rect.bottom + gap : Math.max(margin, rect.top - gap - maxHeight),
      maxHeight
    })
  }, [])

  useLayoutEffect(() => {
    if (open) place()
  }, [open, place])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (triggerRef.current?.contains(target)) return
      if (popoverRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpen(false)
      triggerRef.current?.focus()
    }
    const onReflow = () => place()
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('resize', onReflow)
    window.addEventListener('scroll', onReflow, true)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('resize', onReflow)
      window.removeEventListener('scroll', onReflow, true)
    }
  }, [open, place])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        className={clsx('select-trigger', open && 'open', className)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        style={style}
        onClick={() => setOpen((previous) => !previous)}
      >
        <span className="select-value">{current?.label ?? '—'}</span>
        <ChevronDown size={15} className="select-chevron" />
      </button>

      {open && placement
        ? createPortal(
            <div
              ref={popoverRef}
              className="select-popover"
              role="listbox"
              aria-label={ariaLabel}
              style={{
                left: placement.left,
                top: placement.top,
                width: placement.width,
                maxHeight: placement.maxHeight
              }}
            >
              {options.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={option.value === value}
                  className={clsx('select-option', option.value === value && 'active')}
                  onClick={() => {
                    onChange(option.value)
                    setOpen(false)
                    triggerRef.current?.focus()
                  }}
                >
                  <span className="select-option-text">
                    <span className="select-option-label">{option.label}</span>
                    {option.hint ? <span className="select-option-hint">{option.hint}</span> : null}
                  </span>
                  {option.value === value ? <Check size={14} className="select-check" /> : null}
                </button>
              ))}
            </div>,
            document.body
          )
        : null}
    </>
  )
}
