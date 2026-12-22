import { Stepper, Toggle } from '../components/Controls'
import { GlassCard } from '../components/GlassCard'
import { useHandTracking } from '../hooks/useHandTracking'
import { resetSettings, SETTING_LIMITS, settingsStore, useSettings } from '../state/settings'
import { STATUS_LABELS, useTracking } from '../state/trackingStore'

export function Settings() {
  const s = useSettings((x) => x)
  const { status, isActive, isBusy, start, stop, pause, resume, calibrate } = useHandTracking()
  const backend = useTracking((x) => x.backend)
  const message = useTracking((x) => x.message)

  return (
    <main className="page">
      <section className="page__intro">
        <h1>Settings</h1>
        <p>Tune how HANDWAVE reads your hand. Changes apply instantly and are saved on this device.</p>
      </section>

      <div className="settings-grid">
        <GlassCard depth={2}>
          <h3 className="card-title">Cursor</h3>
          <Stepper
            label="Cursor sensitivity"
            value={s.sensitivity}
            {...SETTING_LIMITS.sensitivity}
            format={(v) => `${v.toFixed(1)}×`}
            onChange={(v) => settingsStore.set({ sensitivity: v })}
            hint="How far the cursor travels for each centimetre of hand movement."
          />
          <Stepper
            label="Smoothing strength"
            value={s.smoothing}
            {...SETTING_LIMITS.smoothing}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => settingsStore.set({ smoothing: v })}
            hint="More smoothing removes jitter but adds a little lag."
          />
          <Toggle label="Show hand skeleton" checked={s.showSkeleton} onChange={(v) => settingsStore.set({ showSkeleton: v })} />
        </GlassCard>

        <GlassCard depth={2}>
          <h3 className="card-title">Gestures</h3>
          <Stepper
            label="Pinch confirmation"
            value={s.pinchConfirmMs}
            {...SETTING_LIMITS.pinchConfirmMs}
            format={(v) => `${v} ms`}
            onChange={(v) => settingsStore.set({ pinchConfirmMs: v })}
            hint="How long a pinch must be held before it counts. Raise it if you get accidental clicks."
          />
          <Stepper
            label="Pause / resume hold"
            value={s.holdMs}
            {...SETTING_LIMITS.holdMs}
            format={(v) => `${(v / 1000).toFixed(1)} s`}
            onChange={(v) => settingsStore.set({ holdMs: v })}
            hint="How long to hold a fist (pause) or open palm (resume)."
          />
          <Toggle
            label="Invert scroll direction"
            hint={s.invertScroll ? 'Hand up moves the page up' : 'Hand up moves content up, like a touchscreen'}
            checked={s.invertScroll}
            onChange={(v) => settingsStore.set({ invertScroll: v })}
          />
        </GlassCard>

        <GlassCard depth={2}>
          <h3 className="card-title">Video player gestures</h3>
          <Toggle label="Hold open palm to play / pause" checked={s.mediaPalmHold} onChange={(v) => settingsStore.set({ mediaPalmHold: v })} />
          <Stepper
            label="Palm hold time"
            value={s.palmHoldMs}
            {...SETTING_LIMITS.palmHoldMs}
            format={(v) => `${(v / 1000).toFixed(1)} s`}
            onChange={(v) => settingsStore.set({ palmHoldMs: v })}
          />
          <Toggle label="Sweep left / right to seek" checked={s.mediaSeekSwipe} onChange={(v) => settingsStore.set({ mediaSeekSwipe: v })} />
          <Stepper
            label="Seek step"
            value={s.seekStepS}
            {...SETTING_LIMITS.seekStepS}
            format={(v) => `${v} s`}
            onChange={(v) => settingsStore.set({ seekStepS: v })}
          />
          <Toggle
            label="Sweep up / down for volume"
            hint="On iPhone this switches sound on / off"
            checked={s.mediaVolumeSwipe}
            onChange={(v) => settingsStore.set({ mediaVolumeSwipe: v })}
          />
          <Toggle label="Two-finger sweep moves between controls" checked={s.mediaFocusNav} onChange={(v) => settingsStore.set({ mediaFocusNav: v })} />
          <Stepper
            label="Sweep distance"
            value={s.swipeScale}
            {...SETTING_LIMITS.swipeScale}
            format={(v) => `${v.toFixed(1)}×`}
            onChange={(v) => settingsStore.set({ swipeScale: v })}
            hint="Raise it if sweeps trigger by accident; lower it if they are hard to trigger. Also applies to scrolling."
          />
        </GlassCard>

        <GlassCard depth={2}>
          <h3 className="card-title">Camera &amp; tracking</h3>
          <div className="status-row">
            <span className="status-row__label">Camera status</span>
            <span className="status-row__value">{STATUS_LABELS[status]}</span>
          </div>
          <div className="status-row">
            <span className="status-row__label">Inference</span>
            <span className="status-row__value">{backend ? `${backend} · on device` : '—'}</span>
          </div>
          <div className="status-row">
            <span className="status-row__label">Calibration centre</span>
            <span className="status-row__value">
              {Math.round(s.calibration.x * 100)}%, {Math.round(s.calibration.y * 100)}%
            </span>
          </div>
          {message && <p className="notice notice--bad">{message}</p>}
          <div className="btn-row wrap">
            {isActive ? (
              <button type="button" className="btn btn--ghost" onClick={stop}>Stop camera</button>
            ) : (
              <button type="button" className="btn" onClick={() => void start()} disabled={isBusy}>Start camera</button>
            )}
            {status === 'paused' ? (
              <button type="button" className="btn" onClick={resume}>Resume</button>
            ) : (
              <button type="button" className="btn btn--ghost" onClick={pause} disabled={status !== 'running'}>Pause</button>
            )}
            <button type="button" className="btn btn--ghost" onClick={calibrate} disabled={status !== 'running'}>Calibrate</button>
            <button type="button" className="btn btn--ghost" onClick={() => settingsStore.set({ calibration: { x: 0.5, y: 0.5 } })}>
              Reset calibration
            </button>
          </div>
        </GlassCard>

        <GlassCard depth={1}>
          <h3 className="card-title">Privacy</h3>
          <p className="muted">
            The camera is used only while tracking is on. Frames are analysed in memory by MediaPipe running in this tab
            and are never recorded, stored or sent anywhere. Only these settings are saved, in your browser’s local
            storage.
          </p>
          <button type="button" className="btn btn--ghost" onClick={resetSettings}>Restore defaults</button>
        </GlassCard>
      </div>
    </main>
  )
}
