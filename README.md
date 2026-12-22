# HANDWAVE

A touchless, spatial web interface. Open it on a phone, allow the front camera, raise a hand, and drive the page with gestures. Hand tracking runs entirely in the browser with MediaPipe Hand Landmarker; no frames leave the device.

| Gesture | Action |
| --- | --- |
| ☝️ Index finger up | Move the virtual cursor (follows the fingertip) |
| 🤏 Pinch thumb + index | Select whatever is under the cursor (one pinch = one click) |
| 🖐️ Open palm, quick sweep up / down | Scroll the page, or the list under the cursor |
| ✊ Fist held ~1 s | Pause interaction |
| 🖐️ Open palm held still ~1 s (while paused) | Resume |

## YouTube

The **YouTube** tab embeds the official YouTube IFrame Player (`playsinline`, own controls) and drives it from the same gesture engine. Point at the video, then:

| Gesture | Action |
| --- | --- |
| 🖐️ Hold an open palm still (0.8 s) | Play / pause |
| 🖐️ Sweep left / right | Seek −/+ 10 s |
| 🖐️ Sweep up / down | Volume ±10 (iPhone: sound on / off) |
| 🤏 Hold a pinch on the timeline, move, release | Scrub |
| ✌️ Sweep two fingers left / right | Move a focus ring between controls; the next pinch presses it |
| ✊ Hold a fist | Pause all gestures (as everywhere) |

All of these can be switched off or tuned in Settings → Video player gestures.

- **Search** uses the YouTube Data API v3 and needs `VITE_YOUTUBE_API_KEY` at build time (restrict the key to the site's domain). Without it, paste any youtube.com / youtu.be / shorts link.
- **iPhone limits:** iOS ignores programmatic volume (hardware buttons only), there is no Fullscreen API for an embedded cross-origin player (HANDWAVE has a cinema mode instead), and the first playback may need one real tap on the video.
- **Open in YouTube** links leave HANDWAVE; gestures cannot control another app or tab.
- Add `?perf` to the URL for an on-screen performance meter (display fps, stutters, detection rate and cost).

## Control a computer (Mac / Windows)

The **Computer** tab turns the phone into a touchless remote for a computer. iOS does not let any web page or app control other iPhone apps, so this drives a computer instead:

```
iPhone (HANDWAVE site, camera + gestures) ──wss──▶ relay/ (pairs by code) ──wss──▶ agent/ (moves the real mouse)
```

- `agent/`: Python desktop agent (`pyautogui` + `websockets`). Double-click `start-mac.command` or `start-windows.bat`; it prints a 6-character code. On macOS allow Terminal under Privacy & Security → Accessibility. The site also serves it as `downloads/handwave-agent.zip` (rebuild the zip after changing `agent/`).
- `relay/`: tiny Node WebSocket server (Render web service `handwave-relay`). It only forwards cursor position, click, scroll and pause messages; phones are accepted only from `ALLOWED_ORIGINS`.
- Gestures in remote mode: point = move the computer's mouse, pinch = left click, palm sweep = scroll, fist / palm hold = pause / resume. Nothing on the phone page is clicked while connected.
- The free relay sleeps when idle; the first connection can take up to a minute.

## Run it

```bash
npm install        # also copies the MediaPipe WASM into public/ and fetches the hand model if missing
npm run dev        # http://localhost:5173 (desktop camera works on localhost)
npm run build      # static site in dist/
npm test           # gesture unit tests + real-hand landmark fixtures
```

### On an iPhone

Safari only allows the camera on **HTTPS** (or `localhost`). Two options:

1. **Deploy `dist/`** to any static HTTPS host (GitHub Pages, Netlify, Vercel, Cloudflare Pages, Render static site). The build uses relative paths, so it works from a sub-path too. Build command `npm run build`, publish directory `dist`.
2. **Test from your computer over LAN**: `npm run dev`, then expose it with an HTTPS tunnel (for example `npx cloudflared tunnel --url http://localhost:5173`) and open the https URL on the phone.

Requires iOS 15+ Safari. Prop the phone up about an arm's length away, in decent light, with your hand inside the camera view.

## How it is built

```
src/
  vision/        handLandmarker.ts (loads MediaPipe, GPU → CPU fallback)
                 landmarkProcessor.ts (21 landmarks → finger states, pinch ratio, palm size)
                 gestureRecognition.ts (debounced state machine → click / swipe / pause / resume)
  controllers/   cursorController.ts (calibrated mapping, One Euro filter, per-frame interpolation)
                 interactionController.ts (hit-testing, hover, single activation)
                 scrollController.ts (finds the scroll container, eased scrolling)
  hooks/         useCamera.ts (getUserMedia, errors, stream teardown)
                 useHandTracking.ts (tracking engine + React hook)
  components/    CameraPreview, VirtualCursor, GlassCard, StatusPanel, GestureIndicator, …
  pages/         Welcome, Dashboard (Control), InteractiveDemo (Explore), Settings
  state/         tiny external stores (tracking status, persisted settings)
```

Design choices that matter:

- **No per-frame React renders.** The tracking loop writes the cursor transform straight to the DOM; React only re-renders when a coarse value (status, gesture) changes.
- **Inference only on new camera frames**, with automatic frame skipping when a device is slow (falls back to ~20 or ~12 detections/s).
- **Scale-invariant gestures.** Pinch distance and finger extension are measured relative to palm size, so they work near or far from the camera. Hands too small in frame are ignored.
- **Conflict-free gestures.** Fist is checked before pinch (a fist brings thumb and index close), a thumbs-up is not a fist, swipes only count with an open palm held for 150 ms, need 10% of the frame in 320 ms, have a 550 ms cooldown, and a reverse stroke within 1 s is treated as the hand returning.
- **Pinch never drags the cursor.** As thumb and index approach, cursor movement is progressively damped and frozen during the pinch.
- **Camera lifecycle.** Camera starts only after the Start button, stops (tracks released) when tracking is turned off, and the app reports denial, missing camera, camera in use, disconnection and background suspension on iOS.

## Testing

- `npm test` runs 18 tests: the gesture state machine (single click per pinch, confirmation time, no clicks while paused, fist/palm holds, swipe threshold, cooldown and return-stroke suppression) and classification of real landmarks captured from MediaPipe's public hand photos (`src/vision/__tests__/fixtures/hands.json`).
- `tests/e2e/` holds the browser checks used during development (need `puppeteer-core` and Chrome):
  - `make-video.sh` builds a fake-camera video from real hand photos; `fake-camera.mjs <video.y4m>` runs the full app in Chrome with it and logs gestures, pauses, resumes and scrolls, then checks the camera is released on stop.
  - `pinch-integration.mjs` drives the engine with synthetic pinch frames over the real DOM and checks the counter increments exactly once per pinch.
