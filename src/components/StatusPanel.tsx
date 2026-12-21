import { STATUS_LABELS, useTracking } from '../state/trackingStore'
import { GlassCard } from './GlassCard'

function Row({ label, value, tone }: { label: string; value: string; tone?: 'ok' | 'warn' | 'bad' | 'muted' }) {
  return (
    <div className="status-row">
      <span className="status-row__label">{label}</span>
      <span className={`status-row__value tone-${tone ?? 'muted'}`}>{value}</span>
    </div>
  )
}

export function StatusPanel() {
  const status = useTracking((s) => s.status)
  const handVisible = useTracking((s) => s.handVisible)
  const tooFar = useTracking((s) => s.handTooFar)
  const cursorActive = useTracking((s) => s.cursorActive)
  const fps = useTracking((s) => s.fps)
  const inferenceMs = useTracking((s) => s.inferenceMs)
  const backend = useTracking((s) => s.backend)
  const hover = useTracking((s) => s.hoverLabel)

  const live = status === 'running' || status === 'paused'
  const statusTone = status === 'running' ? 'ok' : status === 'paused' || status.includes('ing') ? 'warn' : status === 'idle' || status === 'stopped' ? 'muted' : 'bad'
  return (
    <GlassCard className="status-panel">
      <h3 className="card-title">System status</h3>
      <Row label="Camera" value={live ? 'Live · on device' : STATUS_LABELS[status]} tone={live ? 'ok' : statusTone} />
      <Row label="Tracking" value={STATUS_LABELS[status]} tone={statusTone} />
      <Row
        label="Hand"
        value={!live ? '—' : tooFar ? 'Too far away' : handVisible ? 'Visible' : 'Not detected'}
        tone={!live ? 'muted' : tooFar ? 'warn' : handVisible ? 'ok' : 'warn'}
      />
      <Row
        label="Cursor"
        value={!live ? '—' : status === 'paused' ? 'Paused' : cursorActive ? 'Active' : 'Raise index finger'}
        tone={!live ? 'muted' : cursorActive && status === 'running' ? 'ok' : 'warn'}
      />
      {hover && <Row label="Hovering" value={hover} tone="ok" />}
      <Row label="Performance" value={live ? `${fps} fps · ${inferenceMs} ms · ${backend ?? ''}` : '—'} />
    </GlassCard>
  )
}
