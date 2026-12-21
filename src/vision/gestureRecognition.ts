import type { GestureName } from '../state/trackingStore'
import type { ProcessedHand } from './landmarkProcessor'

/** Pinch thresholds on thumb-index distance / palm size, with hysteresis. */
export const PINCH_ENTER = 0.3
export const PINCH_EXIT = 0.45
/** Below this the fingers are "approaching a pinch" and the cursor is progressively damped. */
export const PINCH_APPROACH = 0.65

/** Thumb reach (tip → pinky knuckle / palm size) above which four curled fingers are a thumbs-up, not a fist. */
export const FIST_MAX_THUMB_REACH = 1.25

/** Minimum time a non-pinch gesture must persist before it becomes the stable gesture. */
export const STABLE_MS = 70
/** A swipe must cover this much of the frame height… */
export const SWIPE_DISTANCE = 0.1
/** …within this window… */
export const SWIPE_WINDOW_MS = 320
/** …and then nothing else scrolls for this long. */
export const SWIPE_COOLDOWN_MS = 550
/** A swipe in the opposite direction this soon is treated as the hand returning, not a new swipe. */
export const SWIPE_RETURN_SUPPRESS_MS = 1000
/** Palm must be held open this long before swipes are accepted (rejects transitions). */
const SWIPE_ARM_MS = 150
/** Holding still means the palm stays within this radius (frame fraction). */
const HOLD_STILL_RADIUS = 0.08

export type GestureEvent =
  | { type: 'click' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'swipe'; direction: 'up' | 'down' }

export interface GestureConfig {
  pinchConfirmMs: number
  holdMs: number
}

export interface GestureOutput {
  gesture: GestureName
  events: GestureEvent[]
  holdProgress: number
  holdKind: 'pause' | 'resume' | null
  /** 0..1: how much the cursor should follow the finger (damped while pinching). */
  cursorWeight: number
  cursorVisible: boolean
}

/** Classifies a single frame. `pinching` enables the looser exit threshold (hysteresis). */
export function classifyHand(hand: ProcessedHand | null, pinching: boolean): GestureName {
  if (!hand) return 'none'
  const f = hand.fingers
  const fourCurled = f.index === 'curled' && f.middle === 'curled' && f.ring === 'curled' && f.pinky === 'curled'
  // A thumbs-up also has four curled fingers; only a tucked thumb counts as a fist.
  if (fourCurled && hand.extension.thumb < FIST_MAX_THUMB_REACH) return 'fist'

  const pinchThreshold = pinching ? PINCH_EXIT : PINCH_ENTER
  if (hand.pinchRatio < pinchThreshold && f.index !== 'curled') return 'pinch'

  const fourExtended = f.index === 'extended' && f.middle === 'extended' && f.ring === 'extended' && f.pinky === 'extended'
  if (fourExtended && f.thumb !== 'curled') return 'open_palm'

  if (f.index === 'extended') return 'point'
  if (f.index === 'partial' && hand.pinchRatio < PINCH_APPROACH) return 'point'
  return 'hand'
}

/**
 * Turns per-frame hand features into stable gestures and discrete events.
 * Pure state machine driven by timestamps, so it is unit-testable.
 */
export class GestureRecognizer {
  private stable: GestureName = 'none'
  private candidate: GestureName = 'none'
  private candidateSince = 0
  private stableSince = 0
  private pinchConsumed = false
  private holdStart = 0
  private holdFired = false
  private holdAnchor: { x: number; y: number } | null = null
  private history: Array<{ t: number; x: number; y: number }> = []
  private lastSwipeAt = -Infinity
  private lastSwipeDir: 'up' | 'down' | null = null
  private config: GestureConfig

  constructor(config: GestureConfig) {
    this.config = config
  }

  setConfig(config: GestureConfig) {
    this.config = config
  }

  get current() {
    return this.stable
  }

  reset() {
    this.stable = 'none'
    this.candidate = 'none'
    this.pinchConsumed = false
    this.holdFired = false
    this.holdAnchor = null
    this.history = []
  }

  update(hand: ProcessedHand | null, now: number, paused: boolean): GestureOutput {
    const events: GestureEvent[] = []
    const pinching = this.stable === 'pinch' || this.candidate === 'pinch'
    const raw = classifyHand(hand, pinching)

    if (raw !== this.candidate) {
      this.candidate = raw
      this.candidateSince = now
    }
    const required = this.candidate === 'pinch' ? this.config.pinchConfirmMs : STABLE_MS
    if (this.candidate !== this.stable && now - this.candidateSince >= required) {
      this.stable = this.candidate
      this.stableSince = now
      this.holdStart = now
      this.holdFired = false
      this.holdAnchor = hand ? { x: hand.palmCenter.x, y: hand.palmCenter.y } : null
      this.history = []
      if (this.stable === 'pinch') this.pinchConsumed = false
    }

    // GESTURE 2: pinch → exactly one click per pinch (latched until the fingers separate).
    if (this.stable === 'pinch' && !this.pinchConsumed) {
      this.pinchConsumed = true
      if (!paused) events.push({ type: 'click' })
    }

    // GESTURES 3 & 5: hold a fist to pause, hold an open palm (while paused) to resume.
    let holdProgress = 0
    let holdKind: GestureOutput['holdKind'] = null
    const holdingFist = this.stable === 'fist' && !paused
    const holdingPalm = this.stable === 'open_palm' && paused
    if (hand && (holdingFist || holdingPalm)) {
      holdKind = holdingFist ? 'pause' : 'resume'
      const anchor = this.holdAnchor
      if (!anchor || Math.hypot(hand.palmCenter.x - anchor.x, hand.palmCenter.y - anchor.y) > HOLD_STILL_RADIUS) {
        // Moved too much: restart the hold so a passing gesture never triggers it.
        this.holdAnchor = { x: hand.palmCenter.x, y: hand.palmCenter.y }
        this.holdStart = now
      }
      holdProgress = Math.min(1, (now - this.holdStart) / this.config.holdMs)
      if (holdProgress >= 1 && !this.holdFired) {
        this.holdFired = true
        events.push({ type: holdingFist ? 'pause' : 'resume' })
      }
      if (this.holdFired) holdProgress = 0
    }

    // GESTURE 4: a deliberate vertical sweep of the open palm scrolls.
    if (hand && this.stable === 'open_palm' && !paused && now - this.stableSince >= SWIPE_ARM_MS) {
      const swipe = this.detectSwipe(hand, now)
      if (swipe) events.push({ type: 'swipe', direction: swipe })
    } else {
      this.history = []
    }

    let cursorWeight = 1
    if (this.stable === 'pinch' || this.candidate === 'pinch') cursorWeight = 0
    else if (hand && hand.pinchRatio < PINCH_APPROACH) {
      cursorWeight = Math.max(0, Math.min(1, (hand.pinchRatio - PINCH_ENTER) / (PINCH_APPROACH - PINCH_ENTER)))
    }

    return {
      gesture: this.stable,
      events,
      holdProgress,
      holdKind,
      cursorWeight,
      cursorVisible: !!hand && this.stable !== 'none' && this.stable !== 'fist',
    }
  }

  private detectSwipe(hand: ProcessedHand, now: number): 'up' | 'down' | null {
    const { x, y } = hand.palmCenter
    this.history.push({ t: now, x, y })
    while (this.history.length && now - this.history[0].t > SWIPE_WINDOW_MS) this.history.shift()
    if (now - this.lastSwipeAt < SWIPE_COOLDOWN_MS) return null

    const oldest = this.history[0]
    const dy = y - oldest.y
    const dx = x - oldest.x
    if (Math.abs(dy) < SWIPE_DISTANCE || Math.abs(dy) < Math.abs(dx) * 1.5) return null

    const direction = dy < 0 ? 'up' : 'down'
    this.history = []
    if (this.lastSwipeDir && direction !== this.lastSwipeDir && now - this.lastSwipeAt < SWIPE_RETURN_SUPPRESS_MS) {
      // The hand is travelling back to its starting point after a swipe.
      this.lastSwipeAt = now
      return null
    }
    this.lastSwipeAt = now
    this.lastSwipeDir = direction
    return direction
  }
}
