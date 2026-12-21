import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

/**
 * Loads MediaPipe Hand Landmarker entirely from this site's own origin:
 * the WASM runtime lives in /mediapipe and the model in /models. No camera
 * frames or landmarks ever leave the device.
 */
const BASE = import.meta.env.BASE_URL
const WASM_PATH = `${BASE}mediapipe`
const MODEL_PATH = `${BASE}models/hand_landmarker.task`

export interface LoadedLandmarker {
  landmarker: HandLandmarker
  backend: 'GPU' | 'CPU'
}

let pending: Promise<LoadedLandmarker> | null = null

async function create(delegate: 'GPU' | 'CPU'): Promise<LoadedLandmarker> {
  const fileset = await FilesetResolver.forVisionTasks(WASM_PATH)
  const landmarker = await HandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode: 'VIDEO',
    numHands: 1,
    minHandDetectionConfidence: 0.6,
    minHandPresenceConfidence: 0.6,
    minTrackingConfidence: 0.5,
  })
  return { landmarker, backend: delegate }
}

/**
 * GPU (WebGL2) is much faster on iPhone, but some browsers/devices fail to
 * create the context; in that case fall back to the CPU (WASM SIMD) path.
 */
export function loadHandLandmarker(): Promise<LoadedLandmarker> {
  if (!pending) {
    pending = create('GPU')
      .catch((gpuError: unknown) => {
        console.warn('[handwave] GPU delegate unavailable, using CPU', gpuError)
        return create('CPU')
      })
      .catch((error: unknown) => {
        pending = null // allow a retry later
        throw error
      })
  }
  return pending
}
