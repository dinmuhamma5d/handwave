import puppeteer from 'puppeteer-core'
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0' })
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('without')).click())
await page.evaluate(() => [...document.querySelectorAll('.nav__item')].find((b) => b.textContent.includes('Explore')).click())
await new Promise((r) => setTimeout(r, 800))
const result = await page.evaluate(async () => {
  const { trackingEngine } = await import('/src/hooks/useHandTracking.ts')
  const { cursorController } = await import('/src/controllers/cursorController.ts')
  const { settingsStore } = await import('/src/state/settings.ts')
  const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '+1')
  const r = btn.getBoundingClientRect()
  const { sensitivity, calibration } = settingsStore.get()
  const range = 1 / sensitivity
  const nx = ((r.left + r.width / 2) / innerWidth - 0.5) * range + calibration.x
  const ny = ((r.top + r.height / 2) / innerHeight - 0.5) * range * 0.9 + calibration.y
  const pt = (x, y) => ({ x, y, z: 0 })
  const mk = (fingers, pinchRatio) => ({ screen: [], wrist: pt(nx, ny + 0.3), indexTip: pt(nx, ny), thumbTip: pt(nx, ny), palmCenter: pt(nx, ny + 0.2), palmSize: 0.25,
    fingers: { thumb: 'extended', middle: 'curled', ring: 'curled', pinky: 'curled', ...fingers }, extension: { thumb: 1, index: 1.8, middle: 0.8, ring: 0.8, pinky: 0.8 }, pinchRatio, timestamp: 0 })
  const counter = () => document.querySelector('.counter-card__value').textContent
  const log = []
  let t = performance.now()
  const feed = async (hand, ms) => {
    const end = t + ms
    for (; t < end; t += 33) {
      trackingEngine.handleHand(hand, t)
      cursorController.tick(t)
      await new Promise((r) => requestAnimationFrame(r))
    }
  }
  await feed(mk({ index: 'extended' }, 0.9), 600)
  log.push({ step: 'pointing', hoverMode: document.querySelector('.hw-cursor').dataset.mode, hovered: document.querySelector('.hw-hover')?.textContent, count: counter() })
  await feed(mk({ index: 'partial' }, 0.12), 1500) // long pinch hold
  log.push({ step: 'held pinch 1.5s', mode: document.querySelector('.hw-cursor').dataset.mode, count: counter() })
  await feed(mk({ index: 'extended' }, 0.9), 300)
  await feed(mk({ index: 'partial' }, 0.12), 300)
  await feed(mk({ index: 'extended' }, 0.9), 300)
  log.push({ step: 'second pinch', count: counter() })
  // A 50 ms flick should not count (confirmation = 100 ms).
  await feed(mk({ index: 'partial' }, 0.12), 50)
  await feed(mk({ index: 'extended' }, 0.9), 300)
  log.push({ step: 'flick', count: counter() })
  log.push({ lastEvent: window.__handwave.trackingStore.get().lastEvent })
  return log
})
console.log(JSON.stringify(result, null, 1))
await page.screenshot({ path: '/tmp/e2e/04-pinch.png' })
await browser.close()
