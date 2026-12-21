import puppeteer from 'puppeteer-core'
const code = process.argv[2]
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0' })
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('without')).click())
await page.evaluate(() => [...document.querySelectorAll('.nav__item')].find((b) => b.textContent.includes('Computer')).click())
await new Promise((r) => setTimeout(r, 500))
await page.screenshot({ path: '/tmp/e2e/05-computer.png' })
await page.type('.code-input', code.toLowerCase())
await page.evaluate(async () => {
  const { remoteController } = await import('/src/controllers/remoteController.ts')
  const input = document.querySelector('.code-input').value
  remoteController.connect(input) // same call as the Connect button, without starting a real camera
})
await page.waitForFunction(() => document.querySelector('.remote-live'), { timeout: 10000 })
await page.screenshot({ path: '/tmp/e2e/06-connected.png' })
const log = await page.evaluate(async () => {
  const { trackingEngine } = await import('/src/hooks/useHandTracking.ts')
  const pt = (x, y) => ({ x, y, z: 0 })
  const mk = (x, y, fingers, pinchRatio) => ({ screen: [], wrist: pt(x, y + 0.3), indexTip: pt(x, y), thumbTip: pt(x, y), palmCenter: pt(x, y + 0.2), palmSize: 0.25,
    fingers: { thumb: 'extended', middle: 'curled', ring: 'curled', pinky: 'curled', ...fingers }, extension: { thumb: 1, index: 1.8, middle: 0.8, ring: 0.8, pinky: 0.8 }, pinchRatio, timestamp: 0 })
  const palm = (y) => ({ ...mk(0.5, y, { index: 'extended', middle: 'extended', ring: 'extended', pinky: 'extended' }, 0.9) })
  let t = performance.now()
  const feed = async (fn, ms) => { const end = t + ms; for (; t < end; t += 33) { trackingEngine.handleHand(fn(t), t); await new Promise((r) => setTimeout(r, 33)) } }
  // Sweep the finger from left to right, then pinch, then a palm swipe up.
  const start = t
  await feed((now) => mk(0.3 + ((now - start) / 1500) * 0.4, 0.5, { index: 'extended' }, 0.9), 1500)
  await feed(() => mk(0.7, 0.5, { index: 'partial' }, 0.12), 400)
  await feed(() => mk(0.7, 0.5, { index: 'extended' }, 0.9), 300)
  await feed(() => palm(0.6), 400)
  const s2 = t
  await feed((now) => palm(0.6 - Math.min(1, (now - s2) / 200) * 0.25), 400)
  return window.__handwave.trackingStore.get().lastEvent
})
console.log('last event on phone:', JSON.stringify(log))
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Disconnect').click())
await new Promise((r) => setTimeout(r, 500))
await browser.close()
