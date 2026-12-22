/** YouTube video ids are 11 characters of [A-Za-z0-9_-]. */
const ID_RE = /^[A-Za-z0-9_-]{11}$/

/**
 * Extracts a video id from anything a user might paste: a bare id, a
 * watch URL, youtu.be short link, /shorts/, /embed/, /live/ or m.youtube.com.
 * Returns null when nothing valid is found.
 */
export function parseYouTubeId(input: string): string | null {
  const text = input.trim()
  if (ID_RE.test(text)) return text
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return null
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '')
  let id: string | null = null
  if (host === 'youtu.be') {
    id = url.pathname.split('/')[1] ?? null
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v')
    else {
      const m = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)
      id = m?.[1] ?? null
    }
  }
  return id && ID_RE.test(id) ? id : null
}

/** Start time from ?t=90, ?t=1m30s or &start=90, in seconds. */
export function parseStartSeconds(input: string): number {
  try {
    const url = new URL(/^https?:\/\//i.test(input.trim()) ? input.trim() : `https://${input.trim()}`)
    const t = url.searchParams.get('t') ?? url.searchParams.get('start')
    if (!t) return 0
    if (/^\d+$/.test(t)) return Number(t)
    const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/)
    if (!m) return 0
    return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)
  } catch {
    return 0
  }
}

export const watchUrl = (id: string, t = 0) => `https://www.youtube.com/watch?v=${id}${t > 0 ? `&t=${Math.floor(t)}s` : ''}`

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const s = Math.floor(seconds % 60)
  const m = Math.floor((seconds / 60) % 60)
  const h = Math.floor(seconds / 3600)
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}
