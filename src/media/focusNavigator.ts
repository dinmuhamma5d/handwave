/**
 * Two-finger navigation: a "V" sweep moves a visible focus ring between the
 * player's controls, and the next pinch activates the focused control even if
 * the cursor is elsewhere. The ring disarms after a few seconds of no use.
 */
const FOCUS_CLASS = 'hw-focus'
const ARMED_MS = 4000

class FocusNavigator {
  private current: HTMLElement | null = null
  private armedUntil = 0
  private timer = 0

  private candidates(): HTMLElement[] {
    const scope = document.querySelector('[data-hw-media]') ?? document
    return Array.from(scope.querySelectorAll<HTMLElement>('[data-hw-focusable]')).filter(
      (el) => !(el as HTMLButtonElement).disabled && el.offsetParent !== null,
    )
  }

  /** Moves focus by +1 / -1 (wrapping). Returns the newly focused element's label. */
  move(step: 1 | -1, now = performance.now()): HTMLElement | null {
    const list = this.candidates()
    if (!list.length) return null
    const index = this.current && this.armed(now) ? list.indexOf(this.current) : -1
    const next = index === -1 ? (step > 0 ? list[0] : list[list.length - 1]) : list[(index + step + list.length) % list.length]
    this.set(next)
    this.armedUntil = now + ARMED_MS
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.clear(), ARMED_MS)
    return next
  }

  armed(now = performance.now()) {
    return !!this.current && now < this.armedUntil && this.current.isConnected
  }

  get focused() {
    return this.current
  }

  clear() {
    this.set(null)
    this.armedUntil = 0
  }

  private set(el: HTMLElement | null) {
    this.current?.classList.remove(FOCUS_CLASS)
    el?.classList.add(FOCUS_CLASS)
    this.current = el
  }
}

export const focusNavigator = new FocusNavigator()
