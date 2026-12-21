import type { CSSProperties, ReactNode } from 'react'

interface GlassCardProps {
  children: ReactNode
  className?: string
  /** When provided the card becomes a pinch-selectable target. */
  onSelect?: () => void
  selected?: boolean
  label?: string
  depth?: 1 | 2 | 3
  style?: CSSProperties
}

export function GlassCard({ children, className = '', onSelect, selected, label, depth = 1, style }: GlassCardProps) {
  const classes = `glass glass--d${depth} ${onSelect ? 'glass--interactive' : ''} ${selected ? 'is-selected' : ''} ${className}`
  if (onSelect) {
    return (
      <button
        type="button"
        className={classes}
        onClick={onSelect}
        aria-pressed={selected}
        data-hw-target
        data-hw-label={label}
        style={style}
      >
        {children}
      </button>
    )
  }
  return (
    <div className={classes} style={style}>
      {children}
    </div>
  )
}
