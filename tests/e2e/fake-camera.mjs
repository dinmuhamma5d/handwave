import puppeteer from 'puppeteer-core'
const video = process.argv[2]
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage()
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const logs = []
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`))
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0' })
await page.screenshot({ path: '/tmp/e2e/01-welcome.png' })
const t0 = Date.now()
await page.evaluate(() => {
  const start = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Start')
  start.click()
  const s = window.__handwave.trackingStore
  window.__timeline = []
  const t0 = performance.now()
  let prev = {}
  s.subscribe(() => {
    const st = s.get()
    const keys = ['status', 'gesture', 'handVisible', 'cursorActive', 'backend', 'message', 'hoverLabel']
    const diff = {}
    for (const k of keys) if (st[k] !== prev[k]) diff[k] = st[k]
    if (st.lastEvent !== prev.lastEvent && st.lastEvent) diff.event = st.lastEvent.label
    prev = st
    if (Object.keys(diff).length) window.__timeline.push([Math.round(performance.now() - t0), diff, Math.round(scrollY)])
  })
})
await page.waitForFunction(() => window.__handwave.trackingStore.get().status === 'running', { timeout: 60000 })
console.log('running after', Date.now() - t0, 'ms', await page.evaluate(() => window.__handwave.trackingStore.get().backend))
await new Promise((r) => setTimeout(r, 4000))
await page.screenshot({ path: '/tmp/e2e/02-dashboard.png' })
// Switch to the demo page so there is something to scroll.
await page.evaluate(() => [...document.querySelectorAll('.nav__item')].find((b) => b.textContent.includes('Explore')).click())
const shots = [3000, 6000, 9000, 12000]
for (let i = 0; i < shots.length; i++) {
  await new Promise((r) => setTimeout(r, 3000))
  await page.screenshot({ path: `/tmp/e2e/03-demo-${i}.png` })
}
await new Promise((r) => setTimeout(r, 6000))
const tl = await page.evaluate(() => window.__timeline)
const st = await page.evaluate(() => window.__handwave.trackingStore.get())
for (const row of tl) console.log(JSON.stringify(row))
console.log('final fps', st.fps, 'inference', st.inferenceMs)
// Stop tracking and verify the camera track is released.
await page.evaluate(() => [...document.querySelectorAll('.nav__item')].find((b) => b.textContent.includes('Settings')).click())
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Stop camera').click())
await new Promise((r) => setTimeout(r, 500))
console.log('after stop:', await page.evaluate(() => ({ status: window.__handwave.trackingStore.get().status, live: [...document.querySelectorAll('video')].map((v) => v.srcObject ? v.srcObject.getTracks().map((t) => t.readyState) : 'no stream') })))
console.log(logs.filter((l) => !l.includes('[vite]')).slice(0, 30).join('\n'))
await browser.close()
