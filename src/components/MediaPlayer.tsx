import { useEffect, useRef, useState } from 'react'
import { playerController, useMedia, VOLUME_SUPPORTED } from '../media/playerController'
import { watchUrl } from '../media/youtubeUrl'
import { useTracking } from '../state/trackingStore'
import { Timeline } from './Timeline'

/** Transient centre overlay that confirms each media action (seek, volume, play…). */
function MediaFlash() {
  const flash = useMedia((s) => s.flash)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!flash) return
    setVisible(true)
    const t = window.setTimeout(() => setVisible(false), 1100)
    return () => window.clearTimeout(t)
  }, [flash])
  if (!flash) return null
  const icon = { play: '▶', pause: '❚❚', seek: flash.text.startsWith('−') ? '⏪' : '⏩', volume: '🔊', mute: flash.text === 'Sound off' ? '🔇' : '🔊', info: '✓' }[flash.kind]
  return (
    <div className={`media-flash ${visible ? 'is-visible' : ''}`} aria-live="polite">
      <span className="media-flash__icon">{icon}</span>
      <span className="media-flash__text">{flash.text}</span>
      {flash.value !== undefined && (
        <span className="media-flash__bar">
          <span style={{ width: `${Math.round(flash.value * 100)}%` }} />
        </span>
      )}
    </div>
  )
}

/** Small chip: is the hand being tracked, and do gestures currently reach the player? */
function GestureChip() {
  const status = useTracking((s) => s.status)
  const handVisible = useTracking((s) => s.handVisible)
  const gesture = useTracking((s) => s.gesture)
  const holdKind = useTracking((s) => s.holdKind)
  const holdProgress = useTracking((s) => s.holdProgress)
  let text = 'Camera off'
  let tone = 'off'
  if (status === 'paused') {
    text = 'Paused · hold a palm to resume'
    tone = 'warn'
  } else if (status === 'running') {
    if (!handVisible) {
      text = 'Show your hand'
      tone = 'warn'
    } else if (holdKind === 'toggle' && holdProgress > 0) {
      text = `Hold still… ${Math.round(holdProgress * 100)}%`
      tone = 'on'
    } else {
      text = gesture === 'open_palm' ? 'Palm: sweep ← → seek · ↑ ↓ volume' : gesture === 'two_finger' ? 'V: sweep ← → to pick a control' : 'Tracking'
      tone = 'on'
    }
  }
  return (
    <span className={`gesture-chip tone-${tone}`}>
      <span className="dot" /> {text}
    </span>
  )
}

export function MediaPlayer() {
  const hostRef = useRef<HTMLDivElement>(null)
  const status = useMedia((s) => s.status)
  const videoId = useMedia((s) => s.videoId)
  const title = useMedia((s) => s.title)
  const author = useMedia((s) => s.author)
  const error = useMedia((s) => s.error)
  const muted = useMedia((s) => s.muted)
  const volume = useMedia((s) => s.volume)
  const needsTap = useMedia((s) => s.needsTap)
  const cinema = useMedia((s) => s.cinema)
  const currentTime = useMedia((s) => s.currentTime)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    void playerController.mount(host).then(() => {
      // Coming back to the page: show the last video again, without autoplay.
      const id = playerController.hasVideo ? null : videoId
      if (id) playerController.load(id, 0, false)
    })
    return () => playerController.unmount()
    // Mount once per page visit; videoId is read at mount time on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Leave cinema mode with the Escape key on desktop.
  useEffect(() => {
    if (!cinema) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && playerController.setCinema(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [cinema])

  const playing = status === 'playing' || status === 'buffering'
  const hasVideo = !!videoId && status !== 'error'

  return (
    <section className={`player ${cinema ? 'player--cinema' : ''}`} data-hw-media aria-label="Video player">
      <div className="player__stage">
        <div className={`player__frame ${needsTap ? 'is-tappable' : ''}`} ref={hostRef} />
        {status === 'empty' && (
          <div className="player__empty">
            <span className="player__empty-icon">▶</span>
            <span>Search or paste a YouTube link to start</span>
          </div>
        )}
        {status === 'loading' && <div className="player__empty"><div className="spinner" /></div>}
        {status === 'error' && (
          <div className="player__empty player__error">
            <span>{error}</span>
            {videoId && (
              <a className="btn btn--ghost btn--sm" href={watchUrl(videoId)} target="_blank" rel="noopener noreferrer">
                Open in YouTube ↗
              </a>
            )}
          </div>
        )}
        {needsTap && (
          <div className="player__tap-hint">Tap the video once to start it. iPhone needs one real tap before gestures can play video.</div>
        )}
        <MediaFlash />
      </div>

      <div className="player__controls">
        <div className="player__meta">
          <span className="player__title" title={title}>
            {title || (videoId ? 'Loading…' : 'No video')}
            {author && <span className="muted"> · {author}</span>}
          </span>
          <GestureChip />
        </div>
        <Timeline />
        <div className="player__buttons">
          <button type="button" className="icon-btn" onClick={() => playerController.seekBy(-10)} disabled={!hasVideo} aria-label="Back 10 seconds" data-hw-focusable data-hw-label="Back 10 s">
            ⏪
          </button>
          <button type="button" className="icon-btn icon-btn--lg" onClick={() => playerController.togglePlay()} disabled={!hasVideo} aria-label={playing ? 'Pause' : 'Play'} data-hw-focusable data-hw-label={playing ? 'Pause' : 'Play'}>
            {playing ? '❚❚' : '▶'}
          </button>
          <button type="button" className="icon-btn" onClick={() => playerController.seekBy(10)} disabled={!hasVideo} aria-label="Forward 10 seconds" data-hw-focusable data-hw-label="Forward 10 s">
            ⏩
          </button>
          <span className="player__spacer" />
          <button type="button" className={`icon-btn ${muted ? 'is-on' : ''}`} onClick={() => playerController.toggleMute()} disabled={!hasVideo} aria-label={muted ? 'Unmute' : 'Mute'} data-hw-focusable data-hw-label={muted ? 'Unmute' : 'Mute'}>
            {muted ? '🔇' : '🔊'}
          </button>
          {VOLUME_SUPPORTED && (
            <>
              <button type="button" className="icon-btn" onClick={() => playerController.stepVolume(-1)} disabled={!hasVideo} aria-label="Volume down" data-hw-focusable data-hw-label="Volume down">
                −
              </button>
              <span className="player__volume" aria-label="Volume">{muted ? 0 : volume}%</span>
              <button type="button" className="icon-btn" onClick={() => playerController.stepVolume(1)} disabled={!hasVideo} aria-label="Volume up" data-hw-focusable data-hw-label="Volume up">
                +
              </button>
            </>
          )}
          <button type="button" className="icon-btn" onClick={() => playerController.setCinema(!cinema)} disabled={!hasVideo} aria-label={cinema ? 'Exit cinema mode' : 'Cinema mode'} data-hw-focusable data-hw-label={cinema ? 'Exit cinema' : 'Cinema'}>
            {cinema ? '✕' : '⛶'}
          </button>
          {videoId && (
            <a className="icon-btn" href={watchUrl(videoId, currentTime)} target="_blank" rel="noopener noreferrer" aria-label="Open in YouTube (gestures stop working there)" data-hw-label="Open in YouTube">
              ↗
            </a>
          )}
        </div>
        {!VOLUME_SUPPORTED && <p className="player__note">On iPhone, volume uses the side buttons; gestures switch sound on and off.</p>}
      </div>
    </section>
  )
}
