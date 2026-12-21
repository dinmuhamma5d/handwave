import { GlassCard } from '../components/GlassCard'
import { Logo } from '../components/Logo'
import { cameraSupport } from '../hooks/useCamera'
import { useHandTracking } from '../hooks/useHandTracking'
import { STATUS_LABELS, useTracking } from '../state/trackingStore'

export function Welcome({ onContinue }: { onContinue: () => void }) {
  const { start, isBusy } = useHandTracking()
  const status = useTracking((s) => s.status)
  const message = useTracking((s) => s.message)
  const support = cameraSupport()

  const handleStart = () => {
    // Navigate immediately; the dashboard shows camera/model progress.
    void start()
    onContinue()
  }

  return (
    <main className="welcome">
      <div className="welcome__hero">
        <div className="welcome__logo float-slow">
          <Logo size={88} />
        </div>
        <h1 className="welcome__title">HANDWAVE</h1>
        <p className="welcome__lead">Control this page with your hand. No touch, no controller, just a wave.</p>

        <button type="button" className="btn btn--primary btn--xl" onClick={handleStart} disabled={!support.ok || isBusy}>
          {isBusy ? STATUS_LABELS[status] : 'Start'}
        </button>
        {!support.ok && <p className="notice notice--bad">{support.reason}</p>}
        {message && <p className="notice notice--bad">{message}</p>}
        <button type="button" className="link-btn" onClick={onContinue}>
          Look around without the camera
        </button>
      </div>

      <div className="welcome__grid">
        <GlassCard depth={2} className="welcome__card">
          <h3>Why the camera?</h3>
          <p>
            HANDWAVE uses your front camera to find 21 points on your hand. That is how it knows where you are pointing
            and when you pinch.
          </p>
        </GlassCard>
        <GlassCard depth={2} className="welcome__card">
          <h3>Private by design</h3>
          <p>
            Every frame is processed on this device by MediaPipe. Nothing is recorded, stored, or uploaded, and the
            camera turns off as soon as you stop tracking.
          </p>
        </GlassCard>
        <GlassCard depth={2} className="welcome__card">
          <h3>How to use it</h3>
          <ul className="gesture-list">
            <li><b>☝️ Point</b> to move the cursor</li>
            <li><b>🤏 Pinch</b> to select</li>
            <li><b>🖐️ Sweep up / down</b> to scroll</li>
            <li><b>✊ Hold a fist</b> to pause, <b>🖐️ hold a palm</b> to resume</li>
          </ul>
        </GlassCard>
      </div>
      <p className="welcome__foot">Prop your phone up about an arm’s length away, in good light.</p>
    </main>
  )
}
