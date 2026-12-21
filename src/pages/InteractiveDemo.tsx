import { useState } from 'react'
import { GlassCard } from '../components/GlassCard'

const SPACES = [
  { id: 'aurora', title: 'Aurora', sub: 'Ambient space', hue: 205 },
  { id: 'studio', title: 'Studio', sub: 'Focus mode', hue: 260 },
  { id: 'cinema', title: 'Cinema', sub: 'Immersive view', hue: 230 },
  { id: 'atelier', title: 'Atelier', sub: 'Creative canvas', hue: 285 },
  { id: 'harbor', title: 'Harbor', sub: 'Calm & quiet', hue: 190 },
  { id: 'orbit', title: 'Orbit', sub: 'Night sky', hue: 245 },
]

const TABS = ['Spaces', 'Library', 'Sound'] as const
type Tab = (typeof TABS)[number]

const LIBRARY = Array.from({ length: 14 }, (_, i) => ({
  id: i,
  title: ['Morning light', 'Glass study', 'Tide notes', 'Soft focus', 'Blue hour', 'Paper planes', 'Quiet field'][i % 7],
  meta: `${(i * 7) % 12 + 2} items · updated ${i + 1}d ago`,
}))

const SOUNDS = ['Rain on glass', 'Low tide', 'Forest air', 'Night train', 'Deep space', 'Warm room']

export function InteractiveDemo() {
  const [tab, setTab] = useState<Tab>('Spaces')
  const [selected, setSelected] = useState<string | null>('aurora')
  const [count, setCount] = useState(0)
  const [favorites, setFavorites] = useState<Set<number>>(new Set())
  const [playing, setPlaying] = useState<string | null>(null)
  const [volume, setVolume] = useState(60)

  const toggleFav = (id: number) =>
    setFavorites((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <main className="page">
      <section className="page__intro">
        <h1>Explore</h1>
        <p>Everything here responds to your hand. Hover with a fingertip, pinch to select, sweep a palm to scroll.</p>
      </section>

      <GlassCard depth={2} className="counter-card">
        <div>
          <h3 className="card-title">Pinch test</h3>
          <p className="muted">Each pinch should add exactly one.</p>
        </div>
        <div className="counter-card__value" aria-live="polite">{count}</div>
        <div className="btn-row">
          <button type="button" className="btn btn--primary" onClick={() => setCount((c) => c + 1)}>+1</button>
          <button type="button" className="btn btn--ghost" onClick={() => setCount(0)}>Reset</button>
        </div>
      </GlassCard>

      <div className="segmented" role="tablist" aria-label="Demo sections">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={`segmented__item ${tab === t ? 'is-active' : ''}`} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'Spaces' && (
        <div className="space-grid">
          {SPACES.map((s, i) => (
            <GlassCard
              key={s.id}
              depth={2}
              className="space-card float-card"
              onSelect={() => setSelected(s.id)}
              selected={selected === s.id}
              label={s.title}
              style={{ ['--hue' as string]: s.hue, animationDelay: `${i * -1.3}s` }}
            >
              <div className="space-card__art" />
              <div className="space-card__text">
                <span className="space-card__title">{s.title}</span>
                <span className="space-card__sub">{selected === s.id ? 'Selected' : s.sub}</span>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      {tab === 'Library' && (
        <GlassCard depth={1} className="library">
          <div className="library__head">
            <h3 className="card-title">Collections</h3>
            <span className="muted">{favorites.size} favourited</span>
          </div>
          <div className="library__scroll" data-hw-scroll>
            {LIBRARY.map((item) => (
              <div key={item.id} className="library__row">
                <div className="library__thumb" style={{ ['--hue' as string]: 190 + item.id * 9 }} />
                <div className="library__info">
                  <span>{item.title}</span>
                  <span className="muted">{item.meta}</span>
                </div>
                <button
                  type="button"
                  className={`icon-btn ${favorites.has(item.id) ? 'is-on' : ''}`}
                  onClick={() => toggleFav(item.id)}
                  aria-pressed={favorites.has(item.id)}
                  aria-label={`Favourite ${item.title}`}
                  data-hw-label={`Favourite ${item.title}`}
                >
                  {favorites.has(item.id) ? '★' : '☆'}
                </button>
              </div>
            ))}
          </div>
          <p className="muted small">This list scrolls on its own: point at it, then sweep your palm.</p>
        </GlassCard>
      )}

      {tab === 'Sound' && (
        <GlassCard depth={2} className="sound">
          <h3 className="card-title">Soundscapes</h3>
          <div className="sound__grid">
            {SOUNDS.map((s) => (
              <button key={s} type="button" className={`chip ${playing === s ? 'is-on' : ''}`} onClick={() => setPlaying(playing === s ? null : s)}>
                {playing === s ? '❚❚ ' : '▶ '}
                {s}
              </button>
            ))}
          </div>
          <div className="sound__volume">
            <button type="button" className="icon-btn" onClick={() => setVolume((v) => Math.max(0, v - 10))} aria-label="Volume down">−</button>
            <div className="meter"><div className="meter__fill" style={{ width: `${volume}%` }} /></div>
            <button type="button" className="icon-btn" onClick={() => setVolume((v) => Math.min(100, v + 10))} aria-label="Volume up">+</button>
            <span className="muted">{volume}%</span>
          </div>
          <p className="muted small">{playing ? `Now playing: ${playing} (visual demo, no audio)` : 'Pick a soundscape. This is a visual demo; no audio plays.'}</p>
        </GlassCard>
      )}

      <section className="long-read">
        <h2 className="section-title">Scroll test</h2>
        {[
          ['Spatial, not flat', 'Interfaces that respond to the body feel closer to how we handle real objects. The cursor here is a light you carry with your fingertip.'],
          ['Intent over motion', 'Every gesture needs a moment of intent: a pinch must be held briefly, a fist must be held for a second, a sweep must be fast and long. Idle movement does nothing.'],
          ['Calm feedback', 'The cursor grows when it finds something you can select and contracts when you pinch. A short message confirms every action.'],
          ['On-device', 'The hand model runs in your browser using WebGL or WebAssembly. Your camera image never leaves the phone.'],
          ['Reach the end', 'If you can read this after sweeping your palm upward, scrolling works. Sweep downward to return to the top.'],
        ].map(([title, text], i) => (
          <GlassCard key={title} depth={1} className="read-card">
            <span className="read-card__num">{String(i + 1).padStart(2, '0')}</span>
            <h3>{title}</h3>
            <p>{text}</p>
          </GlassCard>
        ))}
        <button type="button" className="btn btn--ghost back-top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          Back to top
        </button>
      </section>
    </main>
  )
}
