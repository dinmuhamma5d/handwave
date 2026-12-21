import { useEffect, useState } from 'react'
import { useHandTracking } from '../hooks/useHandTracking'
import { STATUS_LABELS, useTracking } from '../state/trackingStore'
import { GestureIndicator } from './GestureIndicator'
import { Logo } from './Logo'

/** Floating top bar: brand, live gesture and status, quick pause control. */
export function HudBar() {
  const { status, isActive, pause, resume, start, isBusy } = useHandTracking()
  return (
    <header className="hud">
      <div className="hud__brand">
        <Logo size={26} />
        <span>HANDWAVE</span>
      </div>
      <div className="hud__center">{isActive && <GestureIndicator compact />}</div>
      <div className="hud__right">
        <span className={`pill pill--${status}`}>
          <span className="dot" />
          {STATUS_LABELS[status]}
        </span>
        {status === 'running' && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={pause}>
            Pause
          </button>
        )}
        {status === 'paused' && (
          <button type="button" className="btn btn--sm" onClick={resume}>
            Resume
          </button>
        )}
        {!isActive && !isBusy && status !== 'idle' && (
          <button type="button" className="btn btn--sm" onClick={start}>
            Start camera
          </button>
        )}
      </div>
    </header>
  )
}

/** Brief toast for each gesture-triggered action, so the user sees what happened. */
export function EventToast() {
  const event = useTracking((s) => s.lastEvent)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!event) return
    setVisible(true)
    const t = window.setTimeout(() => setVisible(false), 1600)
    return () => window.clearTimeout(t)
  }, [event])
  if (!event) return null
  return (
    <div className={`toast toast--${event.kind} ${visible ? 'is-visible' : ''}`} role="status" aria-live="polite" data-hw-ignore>
      {event.label}
    </div>
  )
}

/** Paused overlay hint. */
export function PausedBanner() {
  const status = useTracking((s) => s.status)
  if (status !== 'paused') return null
  return (
    <div className="paused-banner" data-hw-ignore>
      <span>Paused</span> Hold an open palm 🖐️ for a second to resume
    </div>
  )
}
