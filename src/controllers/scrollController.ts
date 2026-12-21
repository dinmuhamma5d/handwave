/**
 * Smooth, gesture-driven scrolling. Finds the scrollable container under the
 * cursor (or falls back to the page) and animates scrollTop with an ease-out
 * curve. Implemented manually so behaviour is identical in every Safari version.
 */
const DURATION_MS = 520

interface Animation {
  el: Element
  from: number
  to: number
  start: number
}

function isScrollable(el: Element) {
  if (el.scrollHeight <= el.clientHeight + 2) return false
  const overflowY = getComputedStyle(el).overflowY
  return overflowY === 'auto' || overflowY === 'scroll'
}

function findScrollContainer(x: number, y: number): Element {
  let el: Element | null = document.elementFromPoint(x, y)
  while (el && el !== document.body && el !== document.documentElement) {
    if (isScrollable(el)) return el
    el = el.parentElement
  }
  return document.scrollingElement ?? document.documentElement
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)

class ScrollController {
  private anim: Animation | null = null
  private raf = 0

  /** direction: +1 scrolls content further down the page, -1 back up. */
  scroll(direction: 1 | -1, x: number, y: number): boolean {
    const el = findScrollContainer(x, y)
    const viewport = el === document.scrollingElement ? window.innerHeight : el.clientHeight
    const max = el.scrollHeight - viewport
    // Chain onto an in-flight animation so quick repeated swipes accumulate.
    const base = this.anim && this.anim.el === el ? this.anim.to : el.scrollTop
    const to = Math.max(0, Math.min(max, base + direction * viewport * 0.6))
    if (Math.abs(to - el.scrollTop) < 1) return false
    this.anim = { el, from: el.scrollTop, to, start: performance.now() }
    cancelAnimationFrame(this.raf)
    this.raf = requestAnimationFrame(this.step)
    return true
  }

  private step = (now: number) => {
    const a = this.anim
    if (!a) return
    const t = Math.min(1, (now - a.start) / DURATION_MS)
    a.el.scrollTop = a.from + (a.to - a.from) * easeOutCubic(t)
    if (t < 1) this.raf = requestAnimationFrame(this.step)
    else this.anim = null
  }
}

export const scrollController = new ScrollController()
