/**
 * Application-level interactions: finds the element under the virtual cursor,
 * manages hover state and activates it on pinch. No OS-level input is faked;
 * we call the element's own click() so React handlers run normally.
 */
export const TARGET_SELECTOR =
  '[data-hw-target], button, a[href], [role="button"], [role="tab"], [role="switch"], input[type="checkbox"], summary'

const PRESS_CLASS = 'hw-press'
const HOVER_CLASS = 'hw-hover'
/** The same element cannot be activated twice within this window. */
const DUPLICATE_GUARD_MS = 450

function isDisabled(el: Element) {
  return (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true'
}

export function labelOf(el: Element | null): string {
  if (!el) return ''
  const explicit = el.getAttribute('data-hw-label') || el.getAttribute('aria-label')
  if (explicit) return explicit
  return (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)
}

class InteractionController {
  private hovered: HTMLElement | null = null
  private lastActivated: { el: HTMLElement; at: number } | null = null
  private listeners = new Set<(el: HTMLElement | null) => void>()

  /** Elements outside the app (e.g. the cursor layer) never intercept the hit test. */
  resolve(x: number, y: number): HTMLElement | null {
    const hit = document.elementFromPoint(x, y)
    const target = hit?.closest<HTMLElement>(TARGET_SELECTOR) ?? null
    if (!target || isDisabled(target) || target.closest('[data-hw-ignore]')) return null
    return target
  }

  updateHover(x: number, y: number) {
    this.setHovered(this.resolve(x, y))
  }

  clearHover() {
    this.setHovered(null)
  }

  get hoveredElement() {
    return this.hovered
  }

  onHoverChange(listener: (el: HTMLElement | null) => void) {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private setHovered(el: HTMLElement | null) {
    if (el === this.hovered) return
    this.hovered?.classList.remove(HOVER_CLASS)
    el?.classList.add(HOVER_CLASS)
    this.hovered = el
    this.listeners.forEach((l) => l(el))
  }

  /**
   * Activates whatever is under (x, y). Returns the label of the activated
   * element, or null when nothing interactive was there / it was a duplicate.
   */
  activate(x: number, y: number, now = performance.now()): { label: string } | null {
    const target = this.resolve(x, y)
    spawnRipple(x, y, !!target)
    if (!target) return null
    return this.activateElement(target, now)
  }

  /** Activates a specific element (used by two-finger focus navigation). */
  activateElement(target: HTMLElement, now = performance.now()): { label: string } | null {
    if (this.lastActivated && this.lastActivated.el === target && now - this.lastActivated.at < DUPLICATE_GUARD_MS) {
      return null
    }
    this.lastActivated = { el: target, at: now }
    target.classList.remove(PRESS_CLASS)
    // Force reflow so the press animation restarts on repeated activation.
    void target.offsetWidth
    target.classList.add(PRESS_CLASS)
    window.setTimeout(() => target.classList.remove(PRESS_CLASS), 420)
    if (target instanceof HTMLElement && typeof target.focus === 'function') {
      target.focus({ preventScroll: true })
    }
    target.click()
    return { label: labelOf(target) }
  }
}

function spawnRipple(x: number, y: number, hit: boolean) {
  const layer = document.getElementById('hw-fx-layer')
  if (!layer) return
  const ripple = document.createElement('div')
  ripple.className = hit ? 'hw-ripple' : 'hw-ripple hw-ripple--miss'
  ripple.style.transform = `translate3d(${x}px, ${y}px, 0)`
  layer.appendChild(ripple)
  window.setTimeout(() => ripple.remove(), 650)
}

export const interactionController = new InteractionController()
