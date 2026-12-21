import type { NormalizedLandmark } from '@mediapipe/tasks-vision'

/** MediaPipe hand landmark indices (21 points). */
export const LM = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_DIP: 11,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_DIP: 15,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_DIP: 19,
  PINKY_TIP: 20,
} as const

export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
]

export type FingerName = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky'
export type FingerState = 'extended' | 'partial' | 'curled'

export interface Point {
  x: number
  y: number
  z: number
}

export interface ProcessedHand {
  /** Landmarks in mirrored, normalized screen space (x: 0 = left of the user's view). */
  screen: Point[]
  wrist: Point
  indexTip: Point
  thumbTip: Point
  palmCenter: Point
  /** Wrist → middle-finger knuckle length in aspect-corrected units; the scale reference. */
  palmSize: number
  fingers: Record<FingerName, FingerState>
  /** Thumb tip ↔ index tip distance divided by palm size. */
  pinchRatio: number
  /** How strongly each finger is extended (tip-to-wrist / knuckle-to-wrist). */
  extension: Record<FingerName, number>
  timestamp: number
}

const FINGERS: ReadonlyArray<readonly [Exclude<FingerName, 'thumb'>, number, number]> = [
  ['index', LM.INDEX_MCP, LM.INDEX_TIP],
  ['middle', LM.MIDDLE_MCP, LM.MIDDLE_TIP],
  ['ring', LM.RING_MCP, LM.RING_TIP],
  ['pinky', LM.PINKY_MCP, LM.PINKY_TIP],
]

/** Thresholds on tip-to-wrist / knuckle-to-wrist. Open fingers ≈ 1.8–2.1, fist ≈ 0.9–1.2. */
export const EXTENDED_RATIO = 1.5
export const CURLED_RATIO = 1.25
/** Thumb: tip-to-pinky-knuckle / palm size. Open ≈ 1.1–1.5, tucked ≈ 0.6–0.9. */
const THUMB_EXTENDED = 1.0
const THUMB_CURLED = 0.8

function dist(a: Point, b: Point) {
  const dx = a.x - b.x
  const dy = a.y - b.y
  const dz = a.z - b.z
  return Math.sqrt(dx * dx + dy * dy + dz * dz)
}

function classify(value: number, extended: number, curled: number): FingerState {
  if (value >= extended) return 'extended'
  if (value <= curled) return 'curled'
  return 'partial'
}

/**
 * Converts raw MediaPipe landmarks into scale-invariant hand features.
 * `aspect` is videoWidth / videoHeight so that distances are isotropic.
 */
export function processLandmarks(
  landmarks: NormalizedLandmark[],
  aspect: number,
  timestamp: number,
): ProcessedHand | null {
  if (landmarks.length < 21) return null

  // Aspect-corrected metric points (units of frame height) for distance maths.
  const m: Point[] = landmarks.map((p) => ({ x: p.x * aspect, y: p.y, z: p.z * aspect }))
  // Mirrored normalized points for mapping to the screen (selfie view).
  const screen: Point[] = landmarks.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z }))

  const wrist = m[LM.WRIST]
  const palmSize = Math.max(dist(wrist, m[LM.MIDDLE_MCP]), 1e-4)

  const extension = { thumb: 0, index: 0, middle: 0, ring: 0, pinky: 0 } as Record<FingerName, number>
  const fingers = {} as Record<FingerName, FingerState>
  for (const [name, mcp, tip] of FINGERS) {
    const ratio = dist(m[tip], wrist) / Math.max(dist(m[mcp], wrist), 1e-4)
    extension[name] = ratio
    fingers[name] = classify(ratio, EXTENDED_RATIO, CURLED_RATIO)
  }
  const thumbReach = dist(m[LM.THUMB_TIP], m[LM.PINKY_MCP]) / palmSize
  extension.thumb = thumbReach
  fingers.thumb = classify(thumbReach, THUMB_EXTENDED, THUMB_CURLED)

  const pinchRatio = dist(m[LM.THUMB_TIP], m[LM.INDEX_TIP]) / palmSize

  const palmIdx = [LM.WRIST, LM.INDEX_MCP, LM.MIDDLE_MCP, LM.RING_MCP, LM.PINKY_MCP]
  const palmCenter = palmIdx.reduce(
    (acc, i) => ({ x: acc.x + screen[i].x / 5, y: acc.y + screen[i].y / 5, z: acc.z + screen[i].z / 5 }),
    { x: 0, y: 0, z: 0 },
  )

  return {
    screen,
    wrist: screen[LM.WRIST],
    indexTip: screen[LM.INDEX_TIP],
    thumbTip: screen[LM.THUMB_TIP],
    palmCenter,
    palmSize,
    fingers,
    extension,
    pinchRatio,
    timestamp,
  }
}
