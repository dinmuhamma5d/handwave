// HANDWAVE relay: pairs one phone with one desktop agent using a short code and
// forwards small JSON gesture messages between them. No video, no storage.
import { randomInt } from 'node:crypto'
import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'

const PORT = Number(process.env.PORT || 8787)
// Origins allowed to connect as a phone (the HANDWAVE site). Agents send no Origin.
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://handwave-yjut.onrender.com,http://localhost:5173,http://localhost:4173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
const MAX_MESSAGE_BYTES = 512
const MAX_MESSAGES_PER_SEC = 120
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O/1/I

/** code -> { agent, phone } */
const rooms = new Map()

function newCode() {
  for (;;) {
    let code = ''
    for (let i = 0; i < 6; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]
    if (!rooms.has(code)) return code
  }
}

const send = (ws, msg) => ws && ws.readyState === ws.OPEN && ws.send(JSON.stringify(msg))

const http = createServer((req, res) => {
  if (req.url === '/healthz') {
    res.writeHead(200, { 'content-type': 'text/plain' })
    return res.end('ok')
  }
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
  res.end('HANDWAVE relay. Connect over WebSocket at /ws.\n')
})

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: MAX_MESSAGE_BYTES })

wss.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://x')
  const role = url.searchParams.get('role')
  ws.isAlive = true
  ws.on('pong', () => (ws.isAlive = true))

  // Simple per-socket rate limit.
  let windowStart = Date.now()
  let count = 0
  const allow = () => {
    const now = Date.now()
    if (now - windowStart > 1000) {
      windowStart = now
      count = 0
    }
    return ++count <= MAX_MESSAGES_PER_SEC
  }

  if (role === 'agent') {
    const code = newCode()
    rooms.set(code, { agent: ws, phone: null })
    send(ws, { t: 'hello', code })
    ws.on('message', (data) => {
      if (!allow()) return
      const room = rooms.get(code)
      if (room?.phone) room.phone.send(data.toString()) // e.g. screen info
    })
    ws.on('close', () => {
      const room = rooms.get(code)
      if (room?.phone) {
        send(room.phone, { t: 'peer-left' })
        room.phone.close(4001, 'agent left')
      }
      rooms.delete(code)
    })
    return
  }

  if (role === 'phone') {
    const origin = req.headers.origin || ''
    if (!ALLOWED_ORIGINS.includes(origin)) return ws.close(4003, 'origin not allowed')
    const code = (url.searchParams.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
    const room = rooms.get(code)
    if (!room) return ws.close(4004, 'unknown code')
    if (room.phone) room.phone.close(4002, 'replaced by another phone')
    room.phone = ws
    send(ws, { t: 'paired' })
    send(room.agent, { t: 'paired' })
    ws.on('message', (data) => {
      if (!allow()) return
      if (rooms.get(code)?.phone !== ws) return
      room.agent.send(data.toString())
    })
    ws.on('close', () => {
      if (room.phone === ws) {
        room.phone = null
        send(room.agent, { t: 'peer-left' })
      }
    })
    return
  }

  ws.close(4000, 'role must be agent or phone')
})

// Drop dead connections (phones that went to sleep, etc.).
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate()
      continue
    }
    ws.isAlive = false
    ws.ping()
  }
}, 20000)

http.listen(PORT, () => console.log(`HANDWAVE relay listening on :${PORT}`))
