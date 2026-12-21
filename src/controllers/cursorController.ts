import { settingsStore } from '../state/settings'
import { OneEuroFilter } from './oneEuroFilter'

export type CursorMode = 'hidden' | 'idle' | 'hover' | 'pinch' | 'paused'

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * Maps the (mirrored, normalized) fingertip position to screen pixels and
 * renders the cursor by writing a transform directly to the DOM each frame,
 * bypassing React so the cursor stays at display refresh rate.
 */
class CursorController {
  /** Filtered target in px. */
  private target = { x: 0, y: 0 }
  /** What is on screen, interpolated toward the target every animation frame. */
  readonly position = { x: 0, y: 0 }
  private fx = new OneEuroFilter(1, 0.005)
  private fy = new OneEuroFilter(1, 0.005)
  private el: HTMLElement | null = null
  private mode: CursorMode = 'hidden'
  private hasTarget = false
  private lastTick = 0

  attach(el: HTMLElement | null) {
    this.el = el
    this.applyMode()
  }

  /** Converts a mirrored normalized camera point to viewport pixels. */
  mapToScreen(nx: number, ny: number) {
    const { sensitivity, calibration } = settingsStore.get()
    const range = 1 / sensitivity
    // Vertical hand travel is more tiring, so give it a little extra gain.
    const sx = clamp((nx - calibration.x) / range + 0.5)
    const sy = clamp((ny - calibration.y) / (range * 0.9) + 0.5)
    return { x: sx * window.innerWidth, y: sy * window.innerHeight }
  }

  /** Feed a new fingertip sample. `weight` < 1 damps movement (pinch approach). */
  update(nx: number, ny: number, timestampMs: number, weight: number) {
    const { smoothing } = settingsStore.get()
    const minCutoff = lerp(4, 0.4, smoothing)
    const beta = lerp(0.03, 0.002, smoothing)
    this.fx.minCutoff = this.fy.minCutoff = minCutoff
    this.fx.beta = this.fy.beta = beta

    const p = this.mapToScreen(nx, ny)
    const x = this.fx.filter(p.x, timestampMs)
    const y = this.fy.filter(p.y, timestampMs)
    if (!this.hasTarget) {
      this.target = { x, y }
      this.position.x = x
      this.position.y = y
      this.hasTarget = true
    } else {
      this.target.x = lerp(this.target.x, x, weight)
      this.target.y = lerp(this.target.y, y, weight)
    }
  }

  lose() {
    this.hasTarget = false
    this.fx.reset()
    this.fy.reset()
    this.setMode('hidden')
  }

  setMode(mode: CursorMode) {
    if (mode === this.mode) return
    this.mode = mode
    this.applyMode()
  }

  /** Filtered (pre-interpolation) cursor target in px: lower latency, used for remote control. */
  get targetPosition() {
    return this.target
  }

  get visible() {
    return this.mode !== 'hidden'
  }

  /** Per-animation-frame interpolation toward the filtered target. */
  tick(now: number) {
    const dt = this.lastTick ? Math.min(now - this.lastTick, 100) : 16.7
    this.lastTick = now
    if (!this.hasTarget) return
    const { smoothing } = settingsStore.get()
    const k = lerp(0.75, 0.3, smoothing)
    const t = 1 - Math.pow(1 - k, dt / 16.7)
    this.position.x = lerp(this.position.x, this.target.x, t)
    this.position.y = lerp(this.position.y, this.target.y, t)
    if (this.el) {
      this.el.style.transform = `translate3d(${this.position.x.toFixed(1)}px, ${this.position.y.toFixed(1)}px, 0)`
    }
  }

  private applyMode() {
    if (this.el) this.el.dataset.mode = this.mode
  }
}

export const cursorController = new CursorController()
