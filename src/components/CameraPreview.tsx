import { useEffect, useRef } from 'react'
import { trackingEngine } from '../hooks/useHandTracking'
import { settingsStore } from '../state/settings'
import { STATUS_LABELS, useTracking } from '../state/trackingStore'
import { HAND_CONNECTIONS, LM } from '../vision/landmarkProcessor'

/**
 * Mirrored live camera preview with the 21-point landmark skeleton drawn on
 * top. Draws only when the tracker has processed a new frame.
 */
export function CameraPreview() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const status = useTracking((s) => s.status)
  const handVisible = useTracking((s) => s.handVisible)
  const calibrating = useTracking((s) => s.calibrating)
  const calibrationProgress = useTracking((s) => s.calibrationProgress)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    return trackingEngine.onFrame((video, hand) => {
      const w = video.videoWidth
      const h = video.videoHeight
      if (!w || !h) {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        return
      }
      // Cap the backing store; the preview never needs full camera resolution.
      const scale = Math.min(1, 480 / Math.max(w, h))
      const cw = Math.round(w * scale)
      const ch = Math.round(h * scale)
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw
        canvas.height = ch
      }
      ctx.save()
      ctx.translate(cw, 0)
      ctx.scale(-1, 1)
      ctx.drawImage(video, 0, 0, cw, ch)
      ctx.restore()
      if (!hand || !settingsStore.get().showSkeleton) return

      const pts = hand.screen.map((p) => ({ x: p.x * cw, y: p.y * ch }))
      ctx.lineWidth = 2
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'
      ctx.beginPath()
      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.moveTo(pts[a].x, pts[a].y)
        ctx.lineTo(pts[b].x, pts[b].y)
      }
      ctx.stroke()
      pts.forEach((p, i) => {
        const key = i === LM.INDEX_TIP || i === LM.THUMB_TIP
        ctx.beginPath()
        ctx.fillStyle = key ? '#8fd3ff' : 'rgba(196,181,253,0.95)'
        ctx.arc(p.x, p.y, key ? 6 : 3.5, 0, Math.PI * 2)
        ctx.fill()
      })
    })
  }, [])

  const live = status === 'running' || status === 'paused'
  return (
    <div className={`camera ${live ? 'is-live' : ''}`}>
      <canvas ref={canvasRef} className="camera__canvas" aria-label="Mirrored camera preview with hand landmarks" />
      {!live && (
        <div className="camera__placeholder">
          {status === 'loading-model' || status === 'requesting-camera' ? <div className="spinner" /> : <span className="camera__icon">◎</span>}
          <span>{STATUS_LABELS[status]}</span>
        </div>
      )}
      {live && (
        <div className={`camera__badge ${handVisible ? 'is-on' : ''}`}>
          <span className="dot" /> {handVisible ? 'Hand detected' : 'Show your hand'}
        </div>
      )}
      {calibrating && (
        <div className="camera__calibrate">
          <div className="camera__calibrate-ring" style={{ ['--p' as string]: calibrationProgress }} />
          <span>Point at the centre of the screen and hold still</span>
        </div>
      )}
    </div>
  )
}
