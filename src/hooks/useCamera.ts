import { useTracking, type TrackingStatus } from '../state/trackingStore'

export class CameraError extends Error {
  readonly kind: Extract<TrackingStatus, 'denied' | 'unsupported' | 'error'>
  constructor(kind: CameraError['kind'], message: string) {
    super(message)
    this.kind = kind
  }
}

export function cameraSupport(): { ok: true } | { ok: false; reason: string } {
  if (!window.isSecureContext) {
    return { ok: false, reason: 'The camera only works over HTTPS. Open this site with an https:// address.' }
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return { ok: false, reason: 'This browser does not expose camera access. On iPhone, use Safari (iOS 15 or later).' }
  }
  return { ok: true }
}

/**
 * Opens the front camera at ~640×480. Must be called from a user gesture
 * (the START button) so Safari shows its permission prompt.
 */
export async function openCamera(): Promise<MediaStream> {
  const support = cameraSupport()
  if (!support.ok) throw new CameraError('unsupported', support.reason)
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: 'user',
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 30, max: 30 },
      },
    })
  } catch (err) {
    const name = err instanceof DOMException ? err.name : ''
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      throw new CameraError(
        'denied',
        'Camera permission was denied. On iPhone: tap “aA” in the address bar → Website Settings → Camera → Allow, then try again.',
      )
    }
    if (name === 'NotFoundError' || name === 'OverconstrainedError') {
      throw new CameraError('error', 'No front-facing camera was found on this device.')
    }
    if (name === 'NotReadableError' || name === 'AbortError') {
      throw new CameraError('error', 'The camera is in use by another app or tab. Close it and try again.')
    }
    throw new CameraError('error', `Could not start the camera${err instanceof Error ? `: ${err.message}` : '.'}`)
  }
}

export function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop())
}

/**
 * Creates the <video> element the tracker reads from. It is kept in the DOM
 * (but visually hidden) because iOS Safari will not decode frames for a
 * detached or display:none video.
 */
export function createVideoElement(): HTMLVideoElement {
  const video = document.createElement('video')
  video.setAttribute('playsinline', '')
  video.setAttribute('webkit-playsinline', '')
  video.muted = true
  video.autoplay = true
  video.playsInline = true
  Object.assign(video.style, {
    position: 'fixed',
    left: '0',
    bottom: '0',
    width: '2px',
    height: '2px',
    opacity: '0.01',
    pointerEvents: 'none',
    zIndex: '-1',
  })
  video.setAttribute('aria-hidden', 'true')
  document.body.appendChild(video)
  return video
}

/** React view of the camera part of the tracking state. */
export function useCamera() {
  const status = useTracking((s) => s.status)
  const message = useTracking((s) => s.message)
  const active = status === 'running' || status === 'paused' || status === 'loading-model'
  return { status, message, active }
}
