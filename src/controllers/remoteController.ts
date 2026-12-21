import { createStore, useStore } from '../state/createStore'

/**
 * Sends gestures to the HANDWAVE desktop agent through the relay. Only tiny
 * JSON messages are sent (normalized cursor position, click, scroll, pause);
 * the camera image never leaves the phone.
 */
export const RELAY_URL: string = import.meta.env.VITE_RELAY_URL || 'wss://handwave-relay.onrender.com/ws'

export type RemoteStatus = 'off' | 'connecting' | 'connected' | 'error'

export interface RemoteState {
  status: RemoteStatus
  code: string
  message: string
  screen: { w: number; h: number } | null
}

export const remoteStore = createStore<RemoteState>({ status: 'off', code: '', message: '', screen: null })
export const useRemote = <S,>(sel: (s: RemoteState) => S) => useStore(remoteStore, sel)

const MOVE_INTERVAL_MS = 1000 / 40

const CLOSE_REASONS: Record<number, string> = {
  4001: 'The computer disconnected. Restart the agent and enter its new code.',
  4002: 'Another phone took over this computer.',
  4003: 'This site is not allowed to use the relay.',
  4004: 'No computer is waiting with that code. Check the code shown by the agent.',
}

class RemoteController {
  private ws: WebSocket | null = null
  private lastMoveAt = 0
  private lastSent = { x: -1, y: -1 }
  private retries = 0
  private manualClose = false

  get connected() {
    return remoteStore.get().status === 'connected'
  }

  connect(rawCode: string) {
    const code = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (code.length !== 6) {
      remoteStore.set({ status: 'error', message: 'The code has 6 characters, like ABC 234.' })
      return
    }
    this.manualClose = false
    this.retries = 0
    this.open(code)
  }

  private open(code: string) {
    this.ws?.close()
    remoteStore.set({ status: 'connecting', code, message: 'Connecting… (the relay can take up to a minute to wake up)' })
    const ws = new WebSocket(`${RELAY_URL}?role=phone&code=${encodeURIComponent(code)}`)
    this.ws = ws
    ws.onmessage = (e) => {
      let msg: { t?: string; w?: number; h?: number }
      try {
        msg = JSON.parse(String(e.data))
      } catch {
        return
      }
      if (msg.t === 'paired') {
        this.retries = 0
        remoteStore.set({ status: 'connected', message: '' })
      } else if (msg.t === 'screen' && msg.w && msg.h) {
        remoteStore.set({ screen: { w: msg.w, h: msg.h } })
      }
    }
    ws.onclose = (e) => {
      if (this.ws !== ws) return
      this.ws = null
      if (this.manualClose) return remoteStore.set({ status: 'off', message: '', screen: null })
      const known = CLOSE_REASONS[e.code]
      // Transient network drops (phone switching Wi-Fi, relay restart): retry a few times.
      if (!known && this.retries < 3) {
        this.retries++
        window.setTimeout(() => !this.manualClose && this.open(code), 1500 * this.retries)
        remoteStore.set({ status: 'connecting', message: 'Connection lost, reconnecting…' })
        return
      }
      remoteStore.set({ status: 'error', message: known ?? 'Could not reach the relay. Check your internet connection.', screen: null })
    }
  }

  disconnect() {
    this.manualClose = true
    this.ws?.close(1000)
    this.ws = null
    remoteStore.set({ status: 'off', message: '', screen: null })
  }

  private send(msg: object) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg))
  }

  /** x, y normalized 0..1 across the screen. Throttled and de-duplicated. */
  move(x: number, y: number, now = performance.now()) {
    if (!this.connected || now - this.lastMoveAt < MOVE_INTERVAL_MS) return
    if (Math.abs(x - this.lastSent.x) < 0.0005 && Math.abs(y - this.lastSent.y) < 0.0005) return
    this.lastMoveAt = now
    this.lastSent = { x, y }
    this.send({ t: 'move', x: +x.toFixed(4), y: +y.toFixed(4) })
  }

  click(x: number, y: number) {
    this.send({ t: 'click', x: +x.toFixed(4), y: +y.toFixed(4) })
  }

  scroll(dir: 1 | -1) {
    this.send({ t: 'scroll', dir })
  }

  state(paused: boolean) {
    this.send({ t: 'state', paused })
  }

  handLost() {
    if (this.lastSent.x === -2) return
    this.lastSent = { x: -2, y: -2 }
    this.send({ t: 'hand-lost' })
  }
}

export const remoteController = new RemoteController()
