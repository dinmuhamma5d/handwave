/**
 * One Euro filter (Casiez et al. 2012): heavy smoothing when the hand is
 * still (kills jitter), light smoothing when it moves fast (keeps latency low).
 */
export class OneEuroFilter {
  private x: number | null = null
  private dx = 0
  private t = 0
  minCutoff: number
  beta: number
  private readonly dCutoff = 1

  constructor(minCutoff: number, beta: number) {
    this.minCutoff = minCutoff
    this.beta = beta
  }

  private alpha(cutoff: number, dt: number) {
    const tau = 1 / (2 * Math.PI * cutoff)
    return 1 / (1 + tau / dt)
  }

  reset() {
    this.x = null
  }

  filter(value: number, timestampMs: number): number {
    if (this.x === null) {
      this.x = value
      this.t = timestampMs
      return value
    }
    const dt = Math.max((timestampMs - this.t) / 1000, 1 / 240)
    this.t = timestampMs
    const rawDx = (value - this.x) / dt
    this.dx += this.alpha(this.dCutoff, dt) * (rawDx - this.dx)
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx)
    this.x += this.alpha(cutoff, dt) * (value - this.x)
    return this.x
  }
}
