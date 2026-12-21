import type { HandLandmarker } from '@mediapipe/tasks-vision'
import { cursorController } from '../controllers/cursorController'
import { interactionController, labelOf } from '../controllers/interactionController'
import { remoteController } from '../controllers/remoteController'
import { scrollController } from '../controllers/scrollController'
import { settingsStore } from '../state/settings'
import { pushEvent, trackingStore, useTracking, type TrackingStatus } from '../state/trackingStore'
import { GestureRecognizer, type GestureEvent } from '../vision/gestureRecognition'
import { processLandmarks, type ProcessedHand } from '../vision/landmarkProcessor'
import { CameraError, createVideoElement, openCamera, stopStream } from './useCamera'

export type FrameListener = (video: HTMLVideoElement, hand: ProcessedHand | null) => void

/** Hands smaller than this (palm length / frame height) are too far for reliable gestures. */
const MIN_PALM_SIZE = 0.07
const CALIBRATION_MS = 1800
const CALIBRATION_TIMEOUT_MS = 8000

/**
 * The tracking engine: owns the camera stream, the MediaPipe landmarker and
 * the requestAnimationFrame loop. It is UI-independent; React only reads its
 * coarse state through trackingStore.
 */
class HandTrackingEngine {
  private video: HTMLVideoElement | null = null
  private stream: MediaStream | null = null
  private landmarker: HandLandmarker | null = null
  private raf = 0
  private running = false
  private paused = false
  private lastVideoTime = -1
  private lastProcessAt = 0
  private inferenceEma = 0
  private frameCount = 0
  private fpsWindowStart = 0
  private hand: ProcessedHand | null = null
  private frameListeners = new Set<FrameListener>()
  private recognizer = new GestureRecognizer(settingsStore.get())
  private calibration: { start: number; samples: Array<{ x: number; y: number }>; lastSeen: number } | null = null
  private startToken = 0
  private wakeLock: { release: () => Promise<void> } | null = null

  constructor() {
    settingsStore.subscribe(() => this.recognizer.setConfig(settingsStore.get()))
    document.addEventListener('visibilitychange', this.onVisibility)
    interactionController.onHoverChange((el) => trackingStore.set({ hoverLabel: labelOf(el) }))
  }

  get latestHand() {
    return this.hand
  }

  get videoElement() {
    return this.video
  }

  onFrame(listener: FrameListener) {
    this.frameListeners.add(listener)
    return () => {
      this.frameListeners.delete(listener)
    }
  }

  /** Called from the START / enable button. Camera first (keeps the user-gesture context), model in parallel. */
  async start() {
    if (this.running) return
    const token = ++this.startToken
    trackingStore.set({ status: 'requesting-camera', message: '' })
    // MediaPipe is code-split so the welcome screen loads instantly.
    const modelPromise = import('../vision/handLandmarker').then((m) => m.loadHandLandmarker())
    modelPromise.catch(() => undefined) // handled below; avoid an unhandled rejection if the camera fails first
    try {
      const stream = await openCamera()
      if (token !== this.startToken) return stopStream(stream)
      this.stream = stream
      this.video ??= createVideoElement()
      this.video.srcObject = stream
      for (const track of stream.getVideoTracks()) {
        track.addEventListener('ended', this.onTrackEnded)
      }
      await this.video.play().catch(() => undefined)

      trackingStore.set({ status: 'loading-model' })
      const { landmarker, backend } = await modelPromise
      if (token !== this.startToken) return
      this.landmarker = landmarker
      this.paused = false
      this.running = true
      this.recognizer.reset()
      trackingStore.set({ status: 'running', backend, message: '' })
      this.fpsWindowStart = performance.now()
      this.raf = requestAnimationFrame(this.loop)
      void this.keepAwake()
    } catch (err) {
      this.teardownCamera()
      if (err instanceof CameraError) {
        trackingStore.set({ status: err.kind, message: err.message })
      } else {
        console.error(err)
        trackingStore.set({
          status: 'error',
          message: 'The hand-tracking model failed to load. Check your connection and try again.',
        })
      }
    }
  }

  /** Tracking toggle off: stops the loop and releases the camera (the green indicator turns off). */
  stop(status: TrackingStatus = 'stopped', message = '') {
    this.startToken++
    this.running = false
    cancelAnimationFrame(this.raf)
    this.teardownCamera()
    void this.wakeLock?.release().catch(() => undefined)
    this.wakeLock = null
    this.hand = null
    this.calibration = null
    cursorController.lose()
    interactionController.clearHover()
    trackingStore.set({
      status,
      message,
      handVisible: false,
      gesture: 'none',
      holdProgress: 0,
      holdKind: null,
      cursorActive: false,
      calibrating: false,
      fps: 0,
    })
    this.frameListeners.forEach((l) => this.video && l(this.video, null))
  }

  pause() {
    if (!this.running || this.paused) return
    this.paused = true
    trackingStore.set({ status: 'paused' })
    interactionController.clearHover()
    remoteController.state(true)
    pushEvent('pause', 'Interaction paused')
  }

  resume() {
    if (!this.running || !this.paused) return
    this.paused = false
    trackingStore.set({ status: 'running' })
    remoteController.state(false)
    pushEvent('resume', 'Interaction resumed')
  }

  startCalibration() {
    if (!this.running) return
    const now = performance.now()
    this.calibration = { start: now, samples: [], lastSeen: now }
    trackingStore.set({ calibrating: true, calibrationProgress: 0 })
  }

  cancelCalibration() {
    this.calibration = null
    trackingStore.set({ calibrating: false, calibrationProgress: 0 })
  }

  /**
   * Hands-free use means nobody touches the phone, so iOS would dim and lock it
   * (which also stops the camera). The Screen Wake Lock API (Safari 16.4+) prevents that.
   */
  private async keepAwake() {
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
    if (!nav.wakeLock || this.wakeLock) return
    try {
      const lock = await nav.wakeLock.request('screen')
      this.wakeLock = lock
      ;(lock as unknown as EventTarget).addEventListener?.('release', () => {
        if (this.wakeLock === lock) this.wakeLock = null
      })
    } catch {
      // Not allowed (e.g. low power mode); tracking still works while the screen is on.
    }
  }

  private teardownCamera() {
    if (this.stream) {
      for (const track of this.stream.getVideoTracks()) track.removeEventListener('ended', this.onTrackEnded)
    }
    stopStream(this.stream)
    this.stream = null
    if (this.video) this.video.srcObject = null
    this.lastVideoTime = -1
  }

  private onTrackEnded = () => {
    if (this.running) this.stop('disconnected', 'The camera stopped sending video. It may have been unplugged or taken by another app.')
  }

  private onVisibility = () => {
    // iOS suspends the camera in the background; check it is still alive on return.
    if (document.visibilityState === 'visible' && this.running) {
      const live = this.stream?.getVideoTracks().some((t) => t.readyState === 'live')
      if (!live) this.stop('disconnected', 'The camera was suspended while the page was in the background.')
      else {
        void this.video?.play().catch(() => undefined)
        void this.keepAwake() // wake locks are released when the page is hidden
      }
    }
  }

  private loop = (now: number) => {
    if (!this.running) return
    this.raf = requestAnimationFrame(this.loop)
    cursorController.tick(now)

    const video = this.video
    const landmarker = this.landmarker
    if (!video || !landmarker || video.readyState < 2 || document.visibilityState !== 'visible') return
    // Only run inference on new camera frames, and back off on slow devices.
    if (video.currentTime === this.lastVideoTime) return
    const minInterval = this.inferenceEma > 45 ? 1000 / 12 : this.inferenceEma > 28 ? 1000 / 20 : 0
    if (now - this.lastProcessAt < minInterval) return
    this.lastVideoTime = video.currentTime
    this.lastProcessAt = now

    const t0 = performance.now()
    let hand: ProcessedHand | null = null
    try {
      const result = landmarker.detectForVideo(video, now)
      const lm = result.landmarks[0]
      if (lm) {
        const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 4 / 3
        hand = processLandmarks(lm, aspect, now)
      }
    } catch (err) {
      console.error('[handwave] detection failed', err)
      return
    }
    const inference = performance.now() - t0
    this.inferenceEma = this.inferenceEma ? this.inferenceEma * 0.9 + inference * 0.1 : inference
    this.hand = hand
    this.handleHand(hand, now)
    this.frameListeners.forEach((l) => l(video, hand))
    this.updateFps(now)
  }

  private handleHand(rawHand: ProcessedHand | null, now: number) {
    const tooFar = !!rawHand && rawHand.palmSize < MIN_PALM_SIZE
    // Confidence check: a tiny, distant hand produces unreliable finger states.
    const hand = tooFar ? null : rawHand
    const out = this.recognizer.update(hand, now, this.paused)

    if (this.calibration) this.updateCalibration(hand, now)

    for (const event of out.events) this.dispatch(event)

    if (hand && out.cursorVisible) {
      cursorController.update(hand.indexTip.x, hand.indexTip.y, now, out.cursorWeight)
      const pos = cursorController.position
      if (this.paused) {
        cursorController.setMode('paused')
        interactionController.clearHover()
      } else if (remoteController.connected) {
        // Remote mode: the phone is a controller; nothing on the phone itself is clicked.
        interactionController.clearHover()
        const target = cursorController.targetPosition
        remoteController.move(target.x / window.innerWidth, target.y / window.innerHeight, now)
        cursorController.setMode(out.gesture === 'pinch' ? 'pinch' : 'idle')
      } else {
        interactionController.updateHover(pos.x, pos.y)
        cursorController.setMode(
          out.gesture === 'pinch' ? 'pinch' : interactionController.hoveredElement ? 'hover' : 'idle',
        )
      }
    } else if (!rawHand) {
      if (remoteController.connected) remoteController.handLost()
      cursorController.lose()
      interactionController.clearHover()
    } else {
      cursorController.setMode(this.paused ? 'paused' : 'hidden')
      interactionController.clearHover()
    }

    trackingStore.set({
      handVisible: !!rawHand,
      handTooFar: tooFar,
      gesture: out.gesture,
      holdKind: out.holdKind,
      holdProgress: Math.round(out.holdProgress * 20) / 20,
      cursorActive: cursorController.visible,
    })
  }

  private dispatch(event: GestureEvent) {
    const { x, y } = cursorController.position
    switch (event.type) {
      case 'click': {
        if (!cursorController.visible) return
        if (remoteController.connected) {
          const target = cursorController.targetPosition
          remoteController.click(target.x / window.innerWidth, target.y / window.innerHeight)
          pushEvent('click', 'Clicked on the computer')
          return
        }
        const hit = interactionController.activate(x, y)
        pushEvent(hit ? 'click' : 'miss', hit ? `Selected “${hit.label}”` : 'Pinch: nothing to select here')
        break
      }
      case 'swipe': {
        const invert = settingsStore.get().invertScroll
        // Default: hand moves up → content moves up (scrolls down the page), like a touchscreen.
        const dir: 1 | -1 = (event.direction === 'up') !== invert ? 1 : -1
        if (remoteController.connected) {
          remoteController.scroll(dir)
          pushEvent('scroll', dir === 1 ? 'Scrolled down on the computer' : 'Scrolled up on the computer')
          return
        }
        const moved = scrollController.scroll(dir, x || window.innerWidth / 2, y || window.innerHeight / 2)
        pushEvent(
          'scroll',
          moved ? (dir === 1 ? 'Scrolled down' : 'Scrolled up') : dir === 1 ? 'Already at the bottom' : 'Already at the top',
        )
        break
      }
      case 'pause':
        this.pause()
        break
      case 'resume':
        this.resume()
        break
    }
  }

  private updateCalibration(hand: ProcessedHand | null, now: number) {
    const c = this.calibration!
    if (now - c.lastSeen > CALIBRATION_TIMEOUT_MS) {
      this.cancelCalibration()
      pushEvent('info', 'Calibration cancelled: no hand seen')
      return
    }
    if (!hand || hand.fingers.index !== 'extended') {
      // Restart the hold whenever the pointing finger is lost.
      c.samples = []
      c.start = now
      trackingStore.set({ calibrationProgress: 0 })
      return
    }
    c.lastSeen = now
    c.samples.push({ x: hand.indexTip.x, y: hand.indexTip.y })
    const progress = Math.min(1, (now - c.start) / CALIBRATION_MS)
    trackingStore.set({ calibrationProgress: Math.round(progress * 20) / 20 })
    if (progress >= 1) {
      const median = (arr: number[]) => arr.sort((a, b) => a - b)[Math.floor(arr.length / 2)]
      const x = median(c.samples.map((s) => s.x))
      const y = median(c.samples.map((s) => s.y))
      settingsStore.set({ calibration: { x, y } })
      this.cancelCalibration()
      cursorController.lose()
      pushEvent('calibrated', 'Calibrated: this is now the centre of the screen')
    }
  }

  private updateFps(now: number) {
    this.frameCount++
    const elapsed = now - this.fpsWindowStart
    if (elapsed >= 1000) {
      trackingStore.set({
        fps: Math.round((this.frameCount * 1000) / elapsed),
        inferenceMs: Math.round(this.inferenceEma),
      })
      this.frameCount = 0
      this.fpsWindowStart = now
    }
  }
}

export const trackingEngine = new HandTrackingEngine()

/** React-facing API for the tracking engine. */
export function useHandTracking() {
  const status = useTracking((s) => s.status)
  return {
    status,
    isActive: status === 'running' || status === 'paused',
    isBusy: status === 'requesting-camera' || status === 'loading-model',
    start: () => trackingEngine.start(),
    stop: () => trackingEngine.stop(),
    pause: () => trackingEngine.pause(),
    resume: () => trackingEngine.resume(),
    calibrate: () => trackingEngine.startCalibration(),
    cancelCalibration: () => trackingEngine.cancelCalibration(),
  }
}
