import { GESTURE_LABELS, useTracking, type GestureName } from '../state/trackingStore'

const ICONS: Record<GestureName, string> = {
  none: '○',
  hand: '✋',
  point: '☝️',
  two_finger: '✌️',
  pinch: '🤏',
  open_palm: '🖐️',
  fist: '✊',
}

/** Shows the recognised gesture and a progress ring for hold gestures. */
export function GestureIndicator({ compact = false }: { compact?: boolean }) {
  const gesture = useTracking((s) => s.gesture)
  const holdProgress = useTracking((s) => s.holdProgress)
  const holdKind = useTracking((s) => s.holdKind)
  const tooFar = useTracking((s) => s.handTooFar)
  const r = 22
  const circumference = 2 * Math.PI * r
  const label = tooFar ? 'Move closer' : GESTURE_LABELS[gesture]
  return (
    <div className={`gesture ${compact ? 'gesture--compact' : ''}`} data-gesture={gesture}>
      <div className="gesture__icon">
        <svg viewBox="0 0 52 52" className="gesture__ring" aria-hidden="true">
          <circle cx="26" cy="26" r={r} className="gesture__track" />
          <circle
            cx="26"
            cy="26"
            r={r}
            className={`gesture__progress ${holdKind === 'pause' ? 'is-pause' : ''}`}
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - holdProgress)}
          />
        </svg>
        <span>{ICONS[gesture]}</span>
      </div>
      <div className="gesture__text">
        <span className="gesture__label">{label}</span>
        {!compact && (
          <span className="gesture__hint">
            {holdKind === 'pause' && holdProgress > 0
              ? 'Keep holding to pause…'
              : holdKind === 'resume' && holdProgress > 0
                ? 'Keep holding to resume…'
                : holdKind === 'toggle' && holdProgress > 0
                  ? 'Hold still to play / pause…'
                : gesture === 'point'
                  ? 'Pinch to select'
                  : gesture === 'two_finger'
                    ? 'Sweep left / right to move between controls'
                    : gesture === 'open_palm'
                    ? 'Sweep up or down to scroll'
                    : gesture === 'fist'
                      ? 'Hold to pause'
                      : ' '}
          </span>
        )}
      </div>
    </div>
  )
}
