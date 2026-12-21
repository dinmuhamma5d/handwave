import { useEffect, useRef } from 'react'
import { cursorController } from '../controllers/cursorController'

/**
 * The virtual cursor. Its position and mode are written straight to the DOM
 * by cursorController, so this component renders exactly once.
 */
export function VirtualCursor() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    cursorController.attach(ref.current)
    return () => cursorController.attach(null)
  }, [])
  return (
    <div className="hw-cursor-layer" aria-hidden="true" data-hw-ignore>
      <div id="hw-fx-layer" className="hw-fx-layer" />
      <div ref={ref} className="hw-cursor" data-mode="hidden">
        <div className="hw-cursor__halo" />
        <div className="hw-cursor__ring" />
        <div className="hw-cursor__dot" />
      </div>
    </div>
  )
}
