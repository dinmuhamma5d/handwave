// Copies the MediaPipe WASM runtime into public/ and downloads the hand model
// so the app serves everything from its own origin (no third-party CDN at runtime).
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const wasmSrc = join(root, 'node_modules/@mediapipe/tasks-vision/wasm')
const wasmDst = join(root, 'public/mediapipe')
mkdirSync(wasmDst, { recursive: true })
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  copyFileSync(join(wasmSrc, f), join(wasmDst, f))
}

const model = join(root, 'public/models/hand_landmarker.task')
if (!existsSync(model)) {
  mkdirSync(dirname(model), { recursive: true })
  const url = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task'
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Model download failed: ${res.status}`)
  writeFileSync(model, Buffer.from(await res.arrayBuffer()))
  console.log('Downloaded hand_landmarker.task')
}
console.log('MediaPipe assets ready in public/')
