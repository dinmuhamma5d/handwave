import { useRef, useState } from 'react'
import { GlassCard } from '../components/GlassCard'
import { MediaPlayer } from '../components/MediaPlayer'
import { useHandTracking } from '../hooks/useHandTracking'
import { playerController } from '../media/playerController'
import { searchAvailable, searchVideos, type SearchResult } from '../media/youtubeSearch'
import { parseStartSeconds, parseYouTubeId } from '../media/youtubeUrl'

/** A public, embeddable sample (Blender Foundation's "Big Buck Bunny") for trying the player without a key. */
const SAMPLE = { id: 'aqz-KE-bpKQ', title: 'Big Buck Bunny', channel: 'Blender', thumbnail: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/mqdefault.jpg' }

export function YouTube() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const abort = useRef<AbortController | null>(null)
  const tracking = useHandTracking()
  const canSearch = searchAvailable()

  const open = (id: string, start = 0) => {
    setMessage('')
    playerController.load(id, start)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const submit = async () => {
    const text = query.trim()
    if (!text) return
    const id = parseYouTubeId(text)
    if (id) return open(id, parseStartSeconds(text))
    if (!canSearch) {
      setMessage('That is not a YouTube link. Search needs an API key, so paste a link like youtube.com/watch?v=… or youtu.be/…')
      return
    }
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    setBusy(true)
    setMessage('')
    try {
      const items = await searchVideos(text, ctrl.signal)
      setResults(items)
      if (!items.length) setMessage('No videos found.')
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setMessage((err as Error).message)
    } finally {
      if (abort.current === ctrl) setBusy(false)
    }
  }

  const list = results.length ? results : [SAMPLE]

  return (
    <main className="page page--media">
      <MediaPlayer />

      <form
        className="media-search"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <input
          className="media-search__input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={canSearch ? 'Search YouTube or paste a link' : 'Paste a YouTube link'}
          inputMode="search"
          enterKeyHint="go"
          autoComplete="off"
          autoCorrect="off"
          aria-label="Search or YouTube link"
        />
        <button type="submit" className="btn btn--primary" disabled={busy || !query.trim()}>
          {busy ? '…' : canSearch ? 'Go' : 'Open'}
        </button>
      </form>
      {message && <p className="notice notice--bad">{message}</p>}
      {!tracking.isActive && !tracking.isBusy && (
        <button type="button" className="btn btn--ghost start-cam" onClick={() => void tracking.start()}>
          Start camera for gestures
        </button>
      )}

      <section>
        <h2 className="section-title">{results.length ? 'Results' : 'Try a video'}</h2>
        <div className="video-grid">
          {list.map((v) => (
            <GlassCard key={v.id} depth={2} className="video-card" onSelect={() => open(v.id)} label={v.title}>
              <img className="video-card__thumb" src={v.thumbnail} alt="" loading="lazy" decoding="async" />
              <span className="video-card__title">{v.title}</span>
              <span className="video-card__channel">{v.channel}</span>
            </GlassCard>
          ))}
        </div>
      </section>

      <GlassCard depth={1} className="external">
        <div>
          <h3 className="card-title">Open YouTube outside HANDWAVE</h3>
          <p className="muted small">
            Opens the YouTube app or a Safari tab. Gestures do not work there: a web page cannot control another app or tab. Come back with the
            “‹ Safari” link at the top-left, or the tabs button.
          </p>
        </div>
        <a className="btn btn--ghost" href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer">
          Open YouTube ↗
        </a>
      </GlassCard>

      <GlassCard depth={1} className="media-help">
        <h3 className="card-title">Gestures on the player</h3>
        <ul className="gesture-list">
          <li><b>☝️ Point</b> at the video, then:</li>
          <li><b>🖐️ Hold an open palm still</b> to play / pause</li>
          <li><b>🖐️ Sweep left / right</b> to seek, <b>up / down</b> for volume</li>
          <li><b>🤏 Hold a pinch on the timeline</b> and move to scrub</li>
          <li><b>✌️ Sweep two fingers</b> to move between buttons, then pinch</li>
          <li><b>✊ Hold a fist</b> to pause all gestures</li>
        </ul>
      </GlassCard>
    </main>
  )
}
