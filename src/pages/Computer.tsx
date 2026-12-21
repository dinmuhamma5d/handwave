import { useState } from 'react'
import { GlassCard } from '../components/GlassCard'
import { remoteController, useRemote } from '../controllers/remoteController'
import { useHandTracking } from '../hooks/useHandTracking'

const AGENT_ZIP = `${import.meta.env.BASE_URL}downloads/handwave-agent.zip`

export function Computer() {
  const status = useRemote((s) => s.status)
  const message = useRemote((s) => s.message)
  const screen = useRemote((s) => s.screen)
  const savedCode = useRemote((s) => s.code)
  const [code, setCode] = useState(savedCode)
  const tracking = useHandTracking()
  const connected = status === 'connected'

  return (
    <main className="page">
      <section className="page__intro">
        <h1>Computer</h1>
        <p>Use your phone as a touchless remote for a Mac or Windows computer. Point to move its mouse, pinch to click, sweep a palm to scroll.</p>
      </section>

      {connected ? (
        <GlassCard depth={3} className="remote-live">
          <div className="remote-live__badge"><span className="dot" /> Connected</div>
          <h2>Controlling your computer</h2>
          <p className="muted">
            {screen ? `Screen ${screen.w}×${screen.h}. ` : ''}Look at the computer screen and raise your hand in front of the phone. Hold a fist to pause, an open palm to resume.
          </p>
          {!tracking.isActive && (
            <button type="button" className="btn btn--primary" onClick={() => void tracking.start()} disabled={tracking.isBusy}>
              Start camera
            </button>
          )}
          <button type="button" className="btn btn--ghost" onClick={() => remoteController.disconnect()} data-hw-ignore>
            Disconnect
          </button>
        </GlassCard>
      ) : (
        <GlassCard depth={2}>
          <h3 className="card-title">Pair with a computer</h3>
          <form
            className="pair-form"
            onSubmit={(e) => {
              e.preventDefault()
              remoteController.connect(code)
              if (!tracking.isActive && !tracking.isBusy) void tracking.start()
            }}
          >
            <input
              className="code-input"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="ABC234"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Pairing code"
            />
            <button type="submit" className="btn btn--primary" disabled={code.length !== 6 || status === 'connecting'}>
              {status === 'connecting' ? 'Connecting…' : 'Connect'}
            </button>
          </form>
          {message && <p className={`notice ${status === 'error' ? 'notice--bad' : ''}`}>{message}</p>}
        </GlassCard>
      )}

      <GlassCard depth={1} className="steps">
        <h3 className="card-title">Set up once</h3>
        <ol>
          <li>
            On the computer, download <a href={AGENT_ZIP} download>handwave-agent.zip</a> and unzip it. It needs Python 3 (
            <a href="https://www.python.org/downloads/" target="_blank" rel="noreferrer">python.org</a>).
          </li>
          <li>
            <b>Mac:</b> double-click <code>start-mac.command</code> (if macOS blocks it, right-click → Open). Then allow Terminal in System Settings → Privacy &amp; Security → Accessibility.
          </li>
          <li>
            <b>Windows:</b> double-click <code>start-windows.bat</code>.
          </li>
          <li>The window shows a 6-character code. Type it above and tap Connect.</li>
          <li>Prop the phone up facing you. Keep this page open: the screen stays awake while tracking.</li>
        </ol>
        <p className="muted small">
          Only the cursor position, clicks and scrolls are sent, through an encrypted connection. The camera image stays on the phone.
        </p>
      </GlassCard>
    </main>
  )
}
