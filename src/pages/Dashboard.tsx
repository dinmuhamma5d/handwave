import { CameraPreview } from '../components/CameraPreview'
import { Stepper, Toggle } from '../components/Controls'
import { GestureIndicator } from '../components/GestureIndicator'
import { GlassCard } from '../components/GlassCard'
import { StatusPanel } from '../components/StatusPanel'
import { useHandTracking } from '../hooks/useHandTracking'
import { SETTING_LIMITS, settingsStore, useSettings } from '../state/settings'
import { useTracking } from '../state/trackingStore'

export function Dashboard() {
  const { status, isActive, isBusy, start, stop, pause, resume, calibrate, cancelCalibration } = useHandTracking()
  const message = useTracking((s) => s.message)
  const calibrating = useTracking((s) => s.calibrating)
  const sensitivity = useSettings((s) => s.sensitivity)

  return (
    <main className="page">
      <section className="page__intro">
        <h1>Control</h1>
        <p>Your live tracking session. Point to move, pinch to select.</p>
      </section>

      {message && <p className="notice notice--bad">{message}</p>}

      <div className="dash-grid">
        <GlassCard depth={3} className="dash-camera">
          <CameraPreview />
          <div className="dash-camera__footer">
            <GestureIndicator />
          </div>
        </GlassCard>

        <div className="dash-side">
          <StatusPanel />

          <GlassCard className="controls-card">
            <h3 className="card-title">Tracking</h3>
            <Toggle
              label="Hand tracking"
              hint={isActive ? 'Camera is on' : isBusy ? 'Starting…' : 'Camera is off'}
              checked={isActive || isBusy}
              onChange={(on) => (on ? void start() : stop())}
            />
            <div className="btn-row">
              {status === 'paused' ? (
                <button type="button" className="btn" onClick={resume}>Resume</button>
              ) : (
                <button type="button" className="btn btn--ghost" onClick={pause} disabled={status !== 'running'}>Pause</button>
              )}
              {calibrating ? (
                <button type="button" className="btn btn--ghost" onClick={cancelCalibration}>Cancel calibration</button>
              ) : (
                <button type="button" className="btn btn--ghost" onClick={calibrate} disabled={status !== 'running'}>Calibrate</button>
              )}
            </div>
            <Stepper
              label="Sensitivity"
              value={sensitivity}
              {...SETTING_LIMITS.sensitivity}
              format={(v) => `${v.toFixed(1)}×`}
              onChange={(v) => settingsStore.set({ sensitivity: v })}
              hint="Higher means less hand movement to cross the screen."
            />
          </GlassCard>
        </div>
      </div>

      <section className="guide">
        <h2 className="section-title">Gestures</h2>
        <div className="guide-grid">
          {[
            ['☝️', 'Point', 'Raise your index finger. The cursor follows its tip.'],
            ['🤏', 'Pinch', 'Touch thumb and index finger to select. One pinch, one click.'],
            ['🖐️', 'Sweep', 'Open palm, move it up or down deliberately to scroll.'],
            ['✊', 'Fist', 'Hold for about a second to pause interaction.'],
            ['🖐️', 'Palm hold', 'While paused, hold an open palm still to resume.'],
          ].map(([icon, title, text]) => (
            <GlassCard key={title} className="guide-card">
              <span className="guide-card__icon">{icon}</span>
              <h4>{title}</h4>
              <p>{text}</p>
            </GlassCard>
          ))}
        </div>
      </section>
    </main>
  )
}
