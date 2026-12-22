import { describe, expect, it } from 'vitest'
import {
  classifyHand,
  GestureRecognizer,
  PINCH_ENTER,
  SWIPE_COOLDOWN_MS,
  type GestureEvent,
} from '../gestureRecognition'
import type { FingerState, ProcessedHand } from '../landmarkProcessor'

type Fingers = ProcessedHand['fingers']
const p = (x = 0.5, y = 0.5) => ({ x, y, z: 0 })

function hand(fingers: Partial<Fingers>, opts: { pinchRatio?: number; y?: number; x?: number } = {}): ProcessedHand {
  const f: Fingers = { thumb: 'extended', index: 'extended', middle: 'curled', ring: 'curled', pinky: 'curled', ...fingers }
  return {
    screen: [],
    wrist: p(),
    indexTip: p(opts.x ?? 0.5, (opts.y ?? 0.5) - 0.2),
    thumbTip: p(),
    palmCenter: p(opts.x ?? 0.5, opts.y ?? 0.5),
    palmSize: 0.2,
    fingers: f,
    extension: { thumb: f.thumb === 'extended' && f.index === 'curled' ? 1.7 : 0.9, index: 1, middle: 1, ring: 1, pinky: 1 },
    pinchRatio: opts.pinchRatio ?? 0.9,
    timestamp: 0,
  }
}

const all = (s: FingerState): Partial<Fingers> => ({ thumb: s, index: s, middle: s, ring: s, pinky: s })
const POINT = hand({})
const PINCH = hand({ index: 'partial' }, { pinchRatio: 0.15 })
const FIST = hand(all('curled'))
const PALM = (y = 0.5) => hand(all('extended'), { y })

/** Feeds the same hand for `ms` at 30 fps and collects events. */
function run(r: GestureRecognizer, h: ProcessedHand | null, from: number, ms: number, paused = false) {
  const events: GestureEvent[] = []
  let last = r.update(h, from, paused)
  events.push(...last.events)
  for (let t = from + 33; t <= from + ms; t += 33) {
    last = r.update(h, t, paused)
    events.push(...last.events)
  }
  return { events, last, end: from + ms }
}

const config = { pinchConfirmMs: 100, holdMs: 1000 }

describe('classifyHand', () => {
  it('recognises the basic poses', () => {
    expect(classifyHand(null, false)).toBe('none')
    expect(classifyHand(POINT, false)).toBe('point')
    expect(classifyHand(PINCH, false)).toBe('pinch')
    expect(classifyHand(FIST, false)).toBe('fist')
    expect(classifyHand(PALM(), false)).toBe('open_palm')
  })

  it('uses hysteresis: a pinch persists until the fingers clearly separate', () => {
    const between = hand({ index: 'partial' }, { pinchRatio: PINCH_ENTER + 0.05 })
    expect(classifyHand(between, false)).not.toBe('pinch')
    expect(classifyHand(between, true)).toBe('pinch')
  })

  it('never reads a fist as a pinch even when thumb and index are close', () => {
    expect(classifyHand(hand(all('curled'), { pinchRatio: 0.1 }), false)).toBe('fist')
  })
})

describe('GestureRecognizer', () => {
  it('fires exactly one click per pinch, however long it is held', () => {
    const r = new GestureRecognizer(config)
    const a = run(r, POINT, 0, 300)
    const b = run(r, PINCH, a.end + 33, 2000)
    expect(b.events.filter((e) => e.type === 'click')).toHaveLength(1)
    // Release and pinch again: one more click.
    const c = run(r, POINT, b.end + 33, 300)
    const d = run(r, PINCH, c.end + 33, 500)
    expect([...c.events, ...d.events].filter((e) => e.type === 'click')).toHaveLength(1)
  })

  it('ignores pinches shorter than the confirmation time', () => {
    const r = new GestureRecognizer({ ...config, pinchConfirmMs: 200 })
    run(r, POINT, 0, 300)
    const flick = run(r, PINCH, 333, 100)
    const after = run(r, POINT, 466, 300)
    expect([...flick.events, ...after.events].some((e) => e.type === 'click')).toBe(false)
  })

  it('does not click while paused', () => {
    const r = new GestureRecognizer(config)
    run(r, POINT, 0, 300, true)
    const b = run(r, PINCH, 333, 600, true)
    expect(b.events).toHaveLength(0)
  })

  it('pauses after holding a fist for the hold duration, once', () => {
    const r = new GestureRecognizer(config)
    run(r, POINT, 0, 200)
    const short = run(r, FIST, 233, 700)
    expect(short.events).toHaveLength(0)
    expect(short.last.holdKind).toBe('pause')
    expect(short.last.holdProgress).toBeGreaterThan(0.5)
    const long = run(r, FIST, short.end + 33, 2000)
    expect(long.events).toEqual([{ type: 'pause' }])
  })

  it('resumes after holding an open palm while paused, and only while paused', () => {
    const r = new GestureRecognizer(config)
    const notPaused = run(r, PALM(), 0, 1500)
    expect(notPaused.events.some((e) => e.type === 'resume')).toBe(false)
    const paused = run(r, PALM(), 1533, 1500, true)
    expect(paused.events).toEqual([{ type: 'resume' }])
  })

  it('scrolls on a fast vertical palm sweep, with cooldown and return-stroke suppression', () => {
    const r = new GestureRecognizer(config)
    let t = 0
    run(r, PALM(0.6), t, 300)
    t = 333
    const events: GestureEvent[] = []
    // Sweep up by 0.25 of the frame in ~200 ms.
    for (let i = 0; i <= 6; i++, t += 33) events.push(...r.update(PALM(0.6 - i * 0.04), t, false).events)
    expect(events).toEqual([{ type: 'swipe', direction: 'up', pose: 'palm' }])

    // Hand drifts back down right away: must not scroll the other way.
    const back: GestureEvent[] = []
    for (let i = 0; i <= 6; i++, t += 33) back.push(...r.update(PALM(0.36 + i * 0.04), t, false).events)
    expect(back).toHaveLength(0)

    // A deliberate second sweep up after the cooldown scrolls again.
    t += SWIPE_COOLDOWN_MS + 600
    run(r, PALM(0.6), t, 200)
    t += 233
    const again: GestureEvent[] = []
    for (let i = 0; i <= 6; i++, t += 33) again.push(...r.update(PALM(0.6 - i * 0.04), t, false).events)
    expect(again).toEqual([{ type: 'swipe', direction: 'up', pose: 'palm' }])
  })

  it('ignores slow drift, and reads a horizontal sweep as left/right (never as scroll)', () => {
    const r = new GestureRecognizer(config)
    run(r, PALM(0.5), 0, 300)
    const events: GestureEvent[] = []
    // Slow: 0.15 over 1.5 s.
    for (let i = 0, t = 333; i < 45; i++, t += 33) events.push(...r.update(PALM(0.5 - i * 0.0033), t, false).events)
    // Horizontal sweep (with slight vertical wobble) on a fresh recognizer.
    const r2 = new GestureRecognizer(config)
    run(r2, hand(all('extended'), { x: 0.3, y: 0.5 }), 0, 300)
    const horizontal: GestureEvent[] = []
    for (let i = 0, t = 333; i < 7; i++, t += 33) horizontal.push(...r2.update(hand(all('extended'), { x: 0.3 + i * 0.06, y: 0.5 + i * 0.012 }), t, false).events)
    expect(events).toHaveLength(0)
    expect(horizontal).toEqual([{ type: 'swipe', direction: 'right', pose: 'palm' }])
  })

  it('reports two-finger sweeps with their own pose', () => {
    const r = new GestureRecognizer(config)
    const V = (x: number) => hand({ index: 'extended', middle: 'extended' }, { x })
    expect(classifyHand(V(0.5), false)).toBe('two_finger')
    run(r, V(0.6), 0, 300)
    const events: GestureEvent[] = []
    for (let i = 0, t = 333; i < 7; i++, t += 33) events.push(...r.update(V(0.6 - i * 0.05), t, false).events)
    expect(events).toEqual([{ type: 'swipe', direction: 'left', pose: 'two' }])
  })

  it('emits palm_hold only when enabled, only once, and not after a sweep', () => {
    const off = new GestureRecognizer(config)
    expect(run(off, PALM(), 0, 2000).events.some((e) => e.type === 'palm_hold')).toBe(false)

    const on = new GestureRecognizer({ ...config, palmHold: true, palmHoldMs: 800 })
    const held = run(on, PALM(), 0, 2500)
    expect(held.events.filter((e) => e.type === 'palm_hold')).toHaveLength(1)

    // Sweep after a short still moment: the sweep fires, the hold does not.
    const r = new GestureRecognizer({ ...config, palmHold: true, palmHoldMs: 800 })
    run(r, PALM(0.6), 0, 400)
    const ev: GestureEvent[] = []
    let t = 433
    for (let i = 0; i <= 6; i++, t += 33) ev.push(...r.update(PALM(0.6 - i * 0.04), t, false).events)
    for (let i = 0; i < 15; i++, t += 33) ev.push(...r.update(PALM(0.36), t, false).events) // 500 ms still
    expect(ev).toEqual([{ type: 'swipe', direction: 'up', pose: 'palm' }])
  })

  it('damps the cursor while fingers approach a pinch', () => {
    const r = new GestureRecognizer(config)
    run(r, POINT, 0, 200)
    const approaching = r.update(hand({}, { pinchRatio: 0.45 }), 233, false)
    expect(approaching.cursorWeight).toBeGreaterThan(0)
    expect(approaching.cursorWeight).toBeLessThan(1)
    const pinching = run(r, PINCH, 266, 300)
    expect(pinching.last.cursorWeight).toBe(0)
  })
})
