import { createStore, useStore } from './createStore'

export type TrackingStatus =
  | 'idle'
  | 'requesting-camera'
  | 'loading-model'
  | 'running'
  | 'paused'
  | 'stopped'
  | 'denied'
  | 'unsupported'
  | 'disconnected'
  | 'error'

export type GestureName = 'none' | 'hand' | 'point' | 'two_finger' | 'pinch' | 'open_palm' | 'fist'

export interface TrackingEvent {
  id: number
  kind: 'click' | 'scroll' | 'pause' | 'resume' | 'calibrated' | 'miss' | 'info'
  label: string
}

export interface TrackingState {
  status: TrackingStatus
  message: string
  handVisible: boolean
  handTooFar: boolean
  gesture: GestureName
  /** 0..1 progress of the fist (pause) or palm (resume) hold. */
  holdProgress: number
  holdKind: 'pause' | 'resume' | 'toggle' | null
  fps: number
  inferenceMs: number
  backend: 'GPU' | 'CPU' | null
  cursorActive: boolean
  hoverLabel: string
  calibrating: boolean
  calibrationProgress: number
  lastEvent: TrackingEvent | null
}

export const trackingStore = createStore<TrackingState>({
  status: 'idle',
  message: '',
  handVisible: false,
  handTooFar: false,
  gesture: 'none',
  holdProgress: 0,
  holdKind: null,
  fps: 0,
  inferenceMs: 0,
  backend: null,
  cursorActive: false,
  hoverLabel: '',
  calibrating: false,
  calibrationProgress: 0,
  lastEvent: null,
})

let eventId = 0
export function pushEvent(kind: TrackingEvent['kind'], label: string) {
  trackingStore.set({ lastEvent: { id: ++eventId, kind, label } })
}

export function useTracking<S>(selector: (s: TrackingState) => S): S {
  return useStore(trackingStore, selector)
}

export const GESTURE_LABELS: Record<GestureName, string> = {
  none: 'No hand',
  hand: 'Hand detected',
  point: 'Pointing',
  two_finger: 'Two fingers',
  pinch: 'Pinch',
  open_palm: 'Open palm',
  fist: 'Closed fist',
}

export const STATUS_LABELS: Record<TrackingStatus, string> = {
  idle: 'Not started',
  'requesting-camera': 'Waiting for camera…',
  'loading-model': 'Loading hand model…',
  running: 'Tracking',
  paused: 'Paused',
  stopped: 'Camera off',
  denied: 'Camera blocked',
  unsupported: 'Not supported',
  disconnected: 'Camera disconnected',
  error: 'Error',
}
