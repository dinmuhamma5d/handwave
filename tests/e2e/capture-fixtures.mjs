import puppeteer from 'puppeteer-core'
import { writeFileSync } from 'node:fs'
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage()
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0' })
const out = await page.evaluate(async () => {
  const { loadHandLandmarker } = await import('/src/vision/handLandmarker.ts')
  const { landmarker } = await loadHandLandmarker()
  const names = ['pointing_up', 'pointing_up_rotated', 'fist', 'thumb_up', 'victory', 'right_hands', 'left_hands']
  const res = {}
  let ts = 1
  for (const n of names) {
    const img = new Image()
    img.src = `/__fixtures/${n}.jpg`
    await img.decode()
    let src = img
    if (n.endsWith('_hands')) {
      // Each of these photos has two hands; keep the open palm side.
      const c = document.createElement('canvas')
      c.width = 360; c.height = img.height
      const crop = n === 'right_hands' ? 360 : 0
      c.getContext('2d').drawImage(img, crop, 0, 360, img.height, 0, 0, 360, img.height)
      src = c
    }
    landmarker.detectForVideo(src, (ts += 1000)) // warm-up frame resets tracking between images
    const r = landmarker.detectForVideo(src, (ts += 1000))
    res[n] = { aspect: src.width / src.height, landmarks: r.landmarks[0]?.map((p) => [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)]) ?? null }
  }
  return res
})
writeFileSync(process.argv[2], JSON.stringify(out, null, 0))
for (const [k, v] of Object.entries(out)) console.log(k, v.landmarks ? 'detected' : 'NONE')
await browser.close()
