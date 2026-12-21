import type { ReactNode } from 'react'

interface StepperProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  format?: (v: number) => string
  onChange: (v: number) => void
  hint?: ReactNode
}

/**
 * A slider with large − / + buttons. Native range inputs cannot be dragged by
 * a virtual cursor, so the buttons make every setting reachable by pinch.
 */
export function Stepper({ label, value, min, max, step, format = String, onChange, hint }: StepperProps) {
  const round = (v: number) => Math.round(v / step) * step
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Number(round(v).toFixed(3)))))
  const pct = ((value - min) / (max - min)) * 100
  return (
    <div className="stepper">
      <div className="stepper__head">
        <span className="stepper__label">{label}</span>
        <span className="stepper__value">{format(value)}</span>
      </div>
      <div className="stepper__body">
        <button type="button" className="icon-btn" onClick={() => set(value - step)} disabled={value <= min} aria-label={`Decrease ${label}`} data-hw-label={`${label} −`}>
          −
        </button>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => set(Number(e.target.value))}
          style={{ ['--pct' as string]: `${pct}%` }}
          aria-label={label}
        />
        <button type="button" className="icon-btn" onClick={() => set(value + step)} disabled={value >= max} aria-label={`Increase ${label}`} data-hw-label={`${label} +`}>
          +
        </button>
      </div>
      {hint && <p className="stepper__hint">{hint}</p>}
    </div>
  )
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="toggle" onClick={() => onChange(!checked)} data-hw-label={label}>
      <span className="toggle__text">
        <span className="toggle__label">{label}</span>
        {hint && <span className="toggle__hint">{hint}</span>}
      </span>
      <span className={`toggle__track ${checked ? 'is-on' : ''}`}>
        <span className="toggle__thumb" />
      </span>
    </button>
  )
}
