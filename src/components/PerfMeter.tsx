import { useEffect, useRef } from 'react'
import { trackingStore } from '../state/trackingStore'

/**
 * On-screen performance meter, shown with ?debug or ?perf in the URL.
 * Measures what the user actually feels: display frame rate, frames that took
 * over 50 ms (visible stutter), and MediaPipe detections per second and cost.
 * Written straight to the DOM so measuring does not itself cause re-renders.
 */
export function PerfMeter() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let frames = 0
    let long = 0
    let worst = 0
    let windowStart = last
    const tick = (now: number) => {
      const dt = now - last
      last = now
      frames++
      if (dt > 50) long++
      worst = Math.max(worst, dt)
      if (now - windowStart >= 1000 && ref.current) {
        const t = trackingStore.get()
        const mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
        ref.current.textContent =
          `UI ${Math.round((frames * 1000) / (now - windowStart))} fps · stutters ${long} · worst ${Math.round(worst)} ms\n` +
          `detect ${t.fps}/s · ${t.inferenceMs} ms · ${t.backend ?? '—'}` +
          (mem ? ` · heap ${Math.round(mem.usedJSHeapSize / 1048576)} MB` : '')
        frames = 0
        long = 0
        worst = 0
        windowStart = now
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return <div ref={ref} className="perf-meter" data-hw-ignore aria-hidden="true" />
}

export const perfEnabled = () => /[?&](debug|perf)\b/.test(window.location.search)
