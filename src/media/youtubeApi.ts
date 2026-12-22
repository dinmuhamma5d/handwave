/**
 * Minimal typings for the official YouTube IFrame Player API
 * (https://developers.google.com/youtube/iframe_api_reference) and a loader
 * that injects the script once.
 */
export const YTState = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const

export interface YTPlayer {
  playVideo(): void
  pauseVideo(): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  mute(): void
  unMute(): void
  isMuted(): boolean
  setVolume(volume: number): void
  getVolume(): number
  getCurrentTime(): number
  getDuration(): number
  getPlayerState(): number
  loadVideoById(opts: { videoId: string; startSeconds?: number }): void
  cueVideoById(opts: { videoId: string; startSeconds?: number }): void
  getVideoData?(): { title?: string; author?: string; video_id?: string }
  getIframe(): HTMLIFrameElement
  destroy(): void
}

export interface YTPlayerOptions {
  videoId?: string
  width?: string | number
  height?: string | number
  host?: string
  playerVars?: Record<string, string | number>
  events?: {
    onReady?: (e: { target: YTPlayer }) => void
    onStateChange?: (e: { data: number; target: YTPlayer }) => void
    onError?: (e: { data: number }) => void
    onAutoplayBlocked?: () => void
  }
}

export interface YTNamespace {
  Player: new (el: HTMLElement | string, opts: YTPlayerOptions) => YTPlayer
}

declare global {
  interface Window {
    YT?: YTNamespace & { loaded?: number }
    onYouTubeIframeAPIReady?: () => void
  }
}

let pending: Promise<YTNamespace> | null = null

export function loadYouTubeApi(timeoutMs = 15000): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (pending) return pending
  pending = new Promise<YTNamespace>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      pending = null
      reject(new Error('YouTube did not load. Check the connection or content blockers.'))
    }, timeoutMs)
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      window.clearTimeout(timer)
      resolve(window.YT!)
    }
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    script.onerror = () => {
      window.clearTimeout(timer)
      pending = null
      script.remove()
      reject(new Error('YouTube could not be reached. Check the connection or content blockers.'))
    }
    document.head.appendChild(script)
  })
  return pending
}

/** Human-readable reasons for the IFrame API's onError codes. */
export const YT_ERRORS: Record<number, string> = {
  2: 'That link does not point to a valid video.',
  5: 'This video cannot be played in the browser player.',
  100: 'This video was removed or is private.',
  101: 'The owner does not allow this video to be played outside YouTube. Open it in YouTube instead.',
  150: 'The owner does not allow this video to be played outside YouTube. Open it in YouTube instead.',
  153: 'YouTube refused to play this video here. Open it in YouTube instead.',
}
