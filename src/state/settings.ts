import { createStore, useStore } from './createStore'

export interface Settings {
  /** 1 = the whole camera frame maps to the screen; higher = less hand travel needed. */
  sensitivity: number
  /** 0 = raw and responsive, 1 = very smooth but laggier. */
  smoothing: number
  /** How long a pinch must be held before it counts as a click. */
  pinchConfirmMs: number
  /** How long a fist / open palm must be held to pause / resume. */
  holdMs: number
  /** Swipe direction: false = hand up scrolls content up (like a touchscreen). */
  invertScroll: boolean
  showSkeleton: boolean
  /** Centre of the comfortable pointing area, in mirrored normalized camera space. */
  calibration: { x: number; y: number }
}

export const DEFAULT_SETTINGS: Settings = {
  sensitivity: 1.6,
  smoothing: 0.5,
  pinchConfirmMs: 100,
  holdMs: 1000,
  invertScroll: false,
  showSkeleton: true,
  calibration: { x: 0.5, y: 0.5 },
}

export const SETTING_LIMITS = {
  sensitivity: { min: 1, max: 3, step: 0.1 },
  smoothing: { min: 0, max: 1, step: 0.1 },
  pinchConfirmMs: { min: 40, max: 400, step: 20 },
  holdMs: { min: 500, max: 2000, step: 100 },
} as const

const KEY = 'handwave.settings.v1'

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) }
  } catch {
    // Private mode or corrupted value: fall back to defaults.
  }
  return DEFAULT_SETTINGS
}

export const settingsStore = createStore<Settings>(load(), (s) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // Storage can be unavailable in Safari private browsing; settings still work for the session.
  }
})

export function resetSettings() {
  settingsStore.set({ ...DEFAULT_SETTINGS })
}

export function useSettings<S>(selector: (s: Settings) => S): S {
  return useStore(settingsStore, selector)
}
