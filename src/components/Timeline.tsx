import { useEffect, useRef } from 'react'
import { mediaStore, playerController, useMedia } from '../media/playerController'
import { formatTime } from '../media/youtubeUrl'

/**
 * Video progress bar. Drag it with a real finger, or hold a pinch on it with
 * the virtual cursor (the tracking engine sends hw:drag* events), and the
 * video jumps to the released position.
 */
export function Timeline() {
  const ref = useRef<HTMLDivElement>(null)
  const current = useMedia((s) => s.currentTime)
  const duration = useMedia((s) => s.duration)
  const scrub = useMedia((s) => s.scrubTime)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const timeAt = (clientX: number) => {
      const r = el.getBoundingClientRect()
      const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width))
      return f * (mediaStore.get().duration || 0)
    }
    const start = (x: number) => mediaStore.set({ scrubTime: timeAt(x) })
    const move = (x: number) => mediaStore.get().scrubTime !== null && mediaStore.set({ scrubTime: timeAt(x) })
    const end = (x: number) => {
      if (mediaStore.get().scrubTime === null) return
      playerController.seekTo(timeAt(x))
      mediaStore.set({ scrubTime: null })
    }
    const hwStart = (e: Event) => start((e as CustomEvent<{ x: number }>).detail.x)
    const hwMove = (e: Event) => move((e as CustomEvent<{ x: number }>).detail.x)
    const hwEnd = (e: Event) => end((e as CustomEvent<{ x: number }>).detail.x)
    const pDown = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId)
      start(e.clientX)
    }
    const pMove = (e: PointerEvent) => move(e.clientX)
    const pUp = (e: PointerEvent) => end(e.clientX)
    el.addEventListener('hw:dragstart', hwStart)
    el.addEventListener('hw:dragmove', hwMove)
    el.addEventListener('hw:dragend', hwEnd)
    el.addEventListener('pointerdown', pDown)
    el.addEventListener('pointermove', pMove)
    el.addEventListener('pointerup', pUp)
    el.addEventListener('pointercancel', pUp)
    return () => {
      el.removeEventListener('hw:dragstart', hwStart)
      el.removeEventListener('hw:dragmove', hwMove)
      el.removeEventListener('hw:dragend', hwEnd)
      el.removeEventListener('pointerdown', pDown)
      el.removeEventListener('pointermove', pMove)
      el.removeEventListener('pointerup', pUp)
      el.removeEventListener('pointercancel', pUp)
    }
  }, [])

  const shown = scrub ?? current
  const pct = duration ? (shown / duration) * 100 : 0
  return (
    <div className="timeline">
      <span className="timeline__time">{formatTime(shown)}</span>
      <div
        ref={ref}
        className={`timeline__track ${scrub !== null ? 'is-scrubbing' : ''}`}
        data-hw-drag
        data-hw-target
        data-hw-label="Timeline"
        role="slider"
        aria-label="Video position"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(shown)}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') playerController.seekBy(5)
          if (e.key === 'ArrowLeft') playerController.seekBy(-5)
        }}
      >
        <div className="timeline__fill" style={{ width: `${pct}%` }} />
        <div className="timeline__knob" style={{ left: `${pct}%` }} />
        {scrub !== null && (
          <div className="timeline__bubble" style={{ left: `${pct}%` }}>
            {formatTime(scrub)}
          </div>
        )}
      </div>
      <span className="timeline__time">{formatTime(duration)}</span>
    </div>
  )
}
