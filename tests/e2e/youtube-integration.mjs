import puppeteer from 'puppeteer-core'
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
const logs = []
page.on('pageerror', (e) => logs.push('pageerror ' + e.message))
page.on('console', (m) => m.type() === 'error' && logs.push('console ' + m.text()))
// Stand-in for the YouTube IFrame API (youtube.com is not reachable from this sandbox).
await page.evaluateOnNewDocument(() => {
  window.__ytCalls = []
  class FakePlayer {
    constructor(el, opts) {
      this.opts = opts; this.state = -1; this.t = 0; this.since = 0; this.vol = 100; this.muted = false; this.id = ''
      const iframe = document.createElement('iframe'); iframe.src = 'about:blank'; el.replaceWith(iframe); this.iframe = iframe
      setTimeout(() => opts.events.onReady({ target: this }), 50)
    }
    log(n, ...a) { window.__ytCalls.push([n, ...a]) }
    emit(s) { this.state = s; this.opts.events.onStateChange({ data: s, target: this }) }
    now() { return this.state === 1 ? this.t + (performance.now() - this.since) / 1000 : this.t }
    loadVideoById({ videoId, startSeconds }) { this.log('load', videoId); this.id = videoId; this.t = startSeconds || 0; setTimeout(() => { this.since = performance.now(); this.emit(1) }, 100) }
    cueVideoById({ videoId }) { this.id = videoId; this.emit(5) }
    playVideo() { this.log('play'); this.since = performance.now(); this.emit(1) }
    pauseVideo() { this.log('pause'); this.t = this.now(); this.emit(2) }
    seekTo(s) { this.log('seek', Math.round(s)); this.t = s; this.since = performance.now() }
    getCurrentTime() { return this.now() }
    getDuration() { return this.id ? 600 : 0 }
    getPlayerState() { return this.state }
    mute() { this.log('mute'); this.muted = true } unMute() { this.log('unmute'); this.muted = false } isMuted() { return this.muted }
    setVolume(v) { this.log('volume', v); this.vol = v } getVolume() { return this.vol }
    getVideoData() { return { title: 'Test video ' + this.id, author: 'HANDWAVE QA', video_id: this.id } }
    getIframe() { return this.iframe } destroy() { this.iframe.remove() }
  }
  window.YT = { Player: FakePlayer, loaded: 1 }
})
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0' })
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('without')).click())
await page.evaluate(() => [...document.querySelectorAll('.nav__item')].find((b) => b.textContent.includes('YouTube')).click())
await new Promise((r) => setTimeout(r, 600))
await page.screenshot({ path: '/tmp/e2e/yt-01-empty.png' })
await page.type('.media-search__input', 'https://youtu.be/aqz-KE-bpKQ?t=30')
await page.click('.media-search button[type=submit]')
await new Promise((r) => setTimeout(r, 800))
const afterLoad = await page.evaluate(() => ({ title: document.querySelector('.player__title')?.textContent, calls: window.__ytCalls.slice() }))
console.log('after load:', JSON.stringify(afterLoad))

const result = await page.evaluate(async () => {
  const { trackingEngine } = await import('/src/hooks/useHandTracking.ts')
  const { settingsStore } = await import('/src/state/settings.ts')
  const { mediaStore } = await import('/src/media/playerController.ts')
  const { sensitivity, calibration } = settingsStore.get()
  const range = 1 / sensitivity
  const toNorm = (px, py) => ({ nx: (px / innerWidth - 0.5) * range + calibration.x, ny: (py / innerHeight - 0.5) * range * 0.9 + calibration.y })
  const pt = (x, y) => ({ x, y, z: 0 })
  const mk = (px, py, fingers, pinchRatio = 0.9, palmDy = 0, palmDx = 0) => {
    const { nx, ny } = toNorm(px, py)
    return { screen: [], wrist: pt(nx, ny + 0.3), indexTip: pt(nx, ny), thumbTip: pt(nx, ny), palmCenter: pt(nx + palmDx, ny + 0.2 + palmDy), palmSize: 0.25,
      fingers: { thumb: 'extended', middle: 'curled', ring: 'curled', pinky: 'curled', ...fingers }, extension: { thumb: 1, index: 1.8, middle: 0.8, ring: 0.8, pinky: 0.8 }, pinchRatio, timestamp: 0 }
  }
  const PALM = { index: 'extended', middle: 'extended', ring: 'extended', pinky: 'extended' }
  const V = { index: 'extended', middle: 'extended' }
  let t = performance.now()
  const feed = async (fn, ms) => { const start = t; const end = t + ms; for (; t < end; t += 33) { trackingEngine.handleHand(fn((t - start) / ms), t); (await import('/src/controllers/cursorController.ts')).cursorController.tick(t); await new Promise((r) => requestAnimationFrame(r)) } }
  const stage = document.querySelector('.player__stage').getBoundingClientRect()
  const cx = stage.left + stage.width / 2, cy = stage.top + stage.height / 2
  const calls = () => window.__ytCalls.map((c) => c.join(':'))
  const out = {}
  const mark = (k) => { out[k] = calls().slice(out.__n || 0); out.__n = window.__ytCalls.length }
  out.__n = window.__ytCalls.length

  await feed(() => mk(cx, cy, { index: 'extended' }), 400) // point at the video
  await feed(() => mk(cx, cy, PALM), 1200) // hold palm still → pause
  mark('palmHold')
  await feed(() => mk(cx, cy, PALM), 200)
  await feed((f) => mk(cx, cy, PALM, 0.9, 0, -0.1 + f * 0.3), 300) // sweep right
  await feed(() => mk(cx, cy, { index: 'extended' }), 1100)
  mark('swipeRight')
  await feed(() => mk(cx, cy, PALM), 250)
  await feed((f) => mk(cx, cy, PALM, 0.9, 0.1 - f * 0.3, 0), 300) // sweep up (volume up)
  await feed(() => mk(cx, cy, { index: 'extended' }), 1100)
  mark('swipeUp')
  await feed(() => mk(cx, cy, V), 250)
  await feed((f) => mk(cx, cy, V, 0.9, 0, 0.1 - f * 0.3), 300) // V sweep left → focus
  out.focused = document.querySelector('.hw-focus')?.getAttribute('data-hw-label')
  const cinemaBefore = mediaStore.get().cinema
  await feed(() => mk(cx, cy, { index: 'extended' }), 300)
  await feed(() => mk(cx, cy, { index: 'partial' }, 0.12), 300) // pinch → activates focused
  await feed(() => mk(cx, cy, { index: 'extended' }), 300)
  mark('focusPinch')
  out.focusPinchToggledCinema = mediaStore.get().cinema !== cinemaBefore
  if (mediaStore.get().cinema) mediaStore.set({ cinema: false })
  await new Promise((r) => setTimeout(r, 300))
  // Pinch-hold drag on the timeline from 20% to 70%.
  window.scrollTo(0, 0)
  await new Promise((r) => setTimeout(r, 300))
  const tl = document.querySelector('.timeline__track').getBoundingClientRect()
  const ty = tl.top + tl.height / 2
  out.scrollY = scrollY
  await feed(() => mk(tl.left + tl.width * 0.2, ty, { index: 'extended' }), 500)
  await feed(() => mk(tl.left + tl.width * 0.2, ty, { index: 'partial' }, 0.12), 250)
  out.scrubbing = mediaStore.get().scrubTime !== null
  const { cursorController } = await import('/src/controllers/cursorController.ts')
  out.cursorAt = [Math.round(cursorController.position.x), Math.round(cursorController.position.y), 'want', Math.round(tl.left + tl.width * 0.2), Math.round(ty)]
  out.elAtCursor = document.elementFromPoint(cursorController.position.x, cursorController.position.y)?.className
  await feed((f) => mk(tl.left + tl.width * (0.2 + f * 0.5), ty, { index: 'partial' }, 0.12), 600)
  await feed(() => mk(tl.left + tl.width * 0.7, ty, { index: 'partial' }, 0.12), 300)
  await feed(() => mk(tl.left + tl.width * 0.7, ty, { index: 'extended' }), 300)
  mark('drag')
  // Sweep while NOT pointing at the video: must not seek, must explain.
  await feed(() => mk(cx, innerHeight - 200, PALM), 250)
  await feed((f) => mk(cx, innerHeight - 200, PALM, 0.9, 0, -0.1 + f * 0.3), 300)
  mark('offVideo')
  out.offVideoEl = document.elementFromPoint(cursorController.position.x, cursorController.position.y)?.className
  out.toast = window.__handwave.trackingStore.get().lastEvent?.label
  delete out.__n
  return out
})
console.log(JSON.stringify(result, null, 1))
await page.screenshot({ path: '/tmp/e2e/yt-02-playing.png' })
await page.evaluate(() => document.querySelector('[data-hw-label="Cinema"]').click())
await new Promise((r) => setTimeout(r, 400))
await page.screenshot({ path: '/tmp/e2e/yt-03-cinema.png' })
await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
await new Promise((r) => setTimeout(r, 400))
await page.screenshot({ path: '/tmp/e2e/yt-04-cinema-landscape.png' })
await page.evaluate(() => document.querySelector('[data-hw-label="Exit cinema"]').click())
await new Promise((r) => setTimeout(r, 400))
await page.screenshot({ path: '/tmp/e2e/yt-05-landscape.png' })
console.log(logs.join('\n') || 'no page errors')
await browser.close()
