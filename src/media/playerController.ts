import { createStore, useStore } from '../state/createStore'
import { loadYouTubeApi, YT_ERRORS, YTState, type YTPlayer } from './youtubeApi'
import { formatTime } from './youtubeUrl'

export type PlayerStatus = 'empty' | 'loading' | 'ready' | 'playing' | 'paused' | 'buffering' | 'ended' | 'error'

export interface MediaFlash {
  id: number
  kind: 'play' | 'pause' | 'seek' | 'volume' | 'mute' | 'info'
  text: string
  /** 0..1 for volume / progress bars in the flash. */
  value?: number
}

export interface MediaState {
  status: PlayerStatus
  videoId: string
  title: string
  author: string
  duration: number
  currentTime: number
  volume: number
  muted: boolean
  error: string
  /** The browser blocked programmatic playback; a real tap on the video is needed once. */
  needsTap: boolean
  cinema: boolean
  /** Position being previewed while the timeline is dragged (null = not dragging). */
  scrubTime: number | null
  flash: MediaFlash | null
}

export const mediaStore = createStore<MediaState>({
  status: 'empty',
  videoId: '',
  title: '',
  author: '',
  duration: 0,
  currentTime: 0,
  volume: 100,
  muted: false,
  error: '',
  needsTap: false,
  cinema: false,
  scrubTime: null,
  flash: null,
})
export const useMedia = <S,>(sel: (s: MediaState) => S) => useStore(mediaStore, sel)

/**
 * iOS (and iPadOS) does not let web pages change media volume: it is hardware
 * buttons only, and YouTube's setVolume is ignored. Mute / unmute does work.
 */
export const VOLUME_SUPPORTED = !(
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
)

export const SEEK_STEP_S = 10
export const VOLUME_STEP = 10

let flashId = 0
function flash(kind: MediaFlash['kind'], text: string, value?: number) {
  mediaStore.set({ flash: { id: ++flashId, kind, text, value } })
}

/**
 * Wraps one YouTube IFrame player. Every control in HANDWAVE (buttons,
 * gestures, timeline drag) goes through these methods.
 */
class PlayerController {
  private player: YTPlayer | null = null
  private host: HTMLElement | null = null
  private ready = false
  private pendingLoad: { id: string; start: number; autoplay: boolean } | null = null
  private poll = 0
  private playCheck = 0

  /** Mounts the iframe into `host` (once per page visit). */
  async mount(host: HTMLElement) {
    if (this.host === host && this.player) return
    this.unmount()
    this.host = host
    const target = document.createElement('div')
    host.appendChild(target)
    try {
      const YT = await loadYouTubeApi()
      if (this.host !== host) return
      this.player = new YT.Player(target, {
        width: '100%',
        height: '100%',
        playerVars: {
          playsinline: 1, // stay inline on iPhone instead of the native fullscreen player
          controls: 0, // HANDWAVE draws its own gesture-friendly controls
          rel: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            this.ready = true
            const p = this.pendingLoad
            this.pendingLoad = null
            if (p) this.load(p.id, p.start, p.autoplay)
            else mediaStore.set({ status: mediaStore.get().videoId ? 'ready' : 'empty' })
          },
          onStateChange: (e) => this.onState(e.data),
          onError: (e) => {
            window.clearTimeout(this.playCheck)
            mediaStore.set({ status: 'error', error: YT_ERRORS[e.data] ?? `YouTube error ${e.data}.` })
          },
          onAutoplayBlocked: () => mediaStore.set({ needsTap: true }),
        },
      })
    } catch (err) {
      mediaStore.set({ status: 'error', error: err instanceof Error ? err.message : 'YouTube could not be loaded.' })
    }
  }

  unmount() {
    window.clearInterval(this.poll)
    window.clearTimeout(this.playCheck)
    try {
      this.player?.destroy()
    } catch {
      // The iframe may already be gone.
    }
    this.player = null
    this.ready = false
    if (this.host) this.host.innerHTML = ''
    this.host = null
    const s = mediaStore.get()
    mediaStore.set({ status: s.videoId ? 'ready' : 'empty', cinema: false, scrubTime: null, needsTap: false })
  }

  get hasVideo() {
    const s = mediaStore.get().status
    return !!this.player && s !== 'empty' && s !== 'loading' && s !== 'error'
  }

  /** Loads a video. autoplay=false only cues it (used when returning to the page). */
  load(videoId: string, startSeconds = 0, autoplay = true) {
    const keepMeta = videoId === mediaStore.get().videoId
    mediaStore.set({
      videoId,
      ...(keepMeta ? {} : { title: '', author: '', duration: 0 }),
      status: 'loading',
      error: '',
      currentTime: startSeconds,
      needsTap: false,
    })
    if (!this.player || !this.ready) {
      this.pendingLoad = { id: videoId, start: startSeconds, autoplay }
      return
    }
    if (autoplay) {
      // loadVideoById tries to autoplay; if the browser refuses, we detect it and ask for one tap.
      this.player.loadVideoById({ videoId, startSeconds })
      this.expectPlaying()
    } else {
      this.player.cueVideoById({ videoId, startSeconds })
    }
  }

  private expectPlaying() {
    window.clearTimeout(this.playCheck)
    this.playCheck = window.setTimeout(() => {
      const state = this.player?.getPlayerState()
      if (state !== YTState.PLAYING && state !== YTState.BUFFERING && mediaStore.get().status !== 'error') {
        mediaStore.set({ needsTap: true, status: 'paused' })
      }
    }, 2500)
  }

  private onState(state: number) {
    const p = this.player
    if (!p) return
    const data = p.getVideoData?.()
    const patch: Partial<MediaState> = {
      duration: p.getDuration() || mediaStore.get().duration,
      muted: p.isMuted(),
      volume: p.getVolume(),
    }
    if (data?.title) patch.title = data.title
    if (data?.author) patch.author = data.author
    switch (state) {
      case YTState.PLAYING:
        patch.status = 'playing'
        patch.needsTap = false
        window.clearTimeout(this.playCheck)
        this.startPolling()
        break
      case YTState.PAUSED:
        patch.status = 'paused'
        break
      case YTState.BUFFERING:
        patch.status = 'buffering'
        break
      case YTState.ENDED:
        patch.status = 'ended'
        break
      case YTState.CUED:
        patch.status = 'ready'
        break
    }
    mediaStore.set(patch)
    this.sample()
  }

  /** Progress is sampled at 4 Hz while playing; the store only notifies on change. */
  private startPolling() {
    window.clearInterval(this.poll)
    this.poll = window.setInterval(() => {
      this.sample()
      const st = mediaStore.get().status
      if (st !== 'playing' && st !== 'buffering') window.clearInterval(this.poll)
    }, 250)
  }

  private sample() {
    if (!this.player) return
    mediaStore.set({ currentTime: Math.floor(this.player.getCurrentTime() * 4) / 4, duration: this.player.getDuration() || mediaStore.get().duration })
  }

  play() {
    if (!this.player) return
    this.player.playVideo()
    this.expectPlaying()
    flash('play', 'Play')
  }

  pause() {
    if (!this.player) return
    this.player.pauseVideo()
    flash('pause', 'Paused')
  }

  togglePlay() {
    const s = mediaStore.get().status
    if (s === 'playing' || s === 'buffering') this.pause()
    else this.play()
  }

  seekTo(seconds: number, showFlash = true) {
    if (!this.player) return
    const duration = mediaStore.get().duration || this.player.getDuration()
    const t = Math.max(0, Math.min(duration ? duration - 0.5 : seconds, seconds))
    this.player.seekTo(t, true)
    mediaStore.set({ currentTime: t })
    if (showFlash) flash('seek', `${formatTime(t)} / ${formatTime(duration)}`, duration ? t / duration : 0)
  }

  seekBy(delta: number) {
    if (!this.player) return
    const now = this.player.getCurrentTime()
    this.seekTo(now + delta, false)
    const d = mediaStore.get().duration
    const t = mediaStore.get().currentTime
    flash('seek', `${delta > 0 ? '+' : '−'}${Math.abs(delta)} s · ${formatTime(t)} / ${formatTime(d)}`, d ? t / d : 0)
  }

  setMuted(muted: boolean) {
    if (!this.player) return
    if (muted) this.player.mute()
    else this.player.unMute()
    mediaStore.set({ muted })
    flash('mute', muted ? 'Sound off' : 'Sound on')
  }

  toggleMute() {
    this.setMuted(!mediaStore.get().muted)
  }

  /** +1 louder / -1 quieter. On iPhone this toggles sound instead (see VOLUME_SUPPORTED). */
  stepVolume(direction: 1 | -1) {
    if (!this.player) return
    if (!VOLUME_SUPPORTED) {
      this.setMuted(direction < 0)
      flash('info', direction < 0 ? 'Sound off · iPhone volume uses the side buttons' : 'Sound on · iPhone volume uses the side buttons')
      return
    }
    const current = mediaStore.get().muted ? 0 : this.player.getVolume()
    const volume = Math.max(0, Math.min(100, current + direction * VOLUME_STEP))
    if (volume > 0 && this.player.isMuted()) this.player.unMute()
    this.player.setVolume(volume)
    if (volume === 0) this.player.mute()
    mediaStore.set({ volume, muted: volume === 0 })
    flash('volume', `Volume ${volume}%`, volume / 100)
  }

  setVolume(volume: number) {
    if (!this.player || !VOLUME_SUPPORTED) return
    const v = Math.max(0, Math.min(100, Math.round(volume)))
    if (v > 0 && this.player.isMuted()) this.player.unMute()
    this.player.setVolume(v)
    mediaStore.set({ volume: v, muted: v === 0 })
  }

  setCinema(on: boolean) {
    mediaStore.set({ cinema: on })
  }

  /** Called when the user really tapped the video once (iOS autoplay unlock). */
  tapUnlocked() {
    mediaStore.set({ needsTap: false })
  }
}

export const playerController = new PlayerController()
