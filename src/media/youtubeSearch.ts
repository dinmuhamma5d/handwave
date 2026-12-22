/**
 * Video search through the YouTube Data API v3 (search.list, 100 quota units
 * per call). Requires VITE_YOUTUBE_API_KEY at build time; restrict that key to
 * this site's domain in Google Cloud because it is visible in the browser.
 */
export const YOUTUBE_API_KEY: string = import.meta.env.VITE_YOUTUBE_API_KEY || ''
export const searchAvailable = () => YOUTUBE_API_KEY.length > 0

export interface SearchResult {
  id: string
  title: string
  channel: string
  thumbnail: string
}

interface ApiItem {
  id?: { videoId?: string }
  snippet?: {
    title?: string
    channelTitle?: string
    thumbnails?: Record<string, { url?: string }>
  }
}

/** The API returns titles with HTML entities (&amp;, &#39;); decode them as text. */
function decodeEntities(text: string) {
  const el = document.createElement('textarea')
  el.innerHTML = text
  return el.value
}

export async function searchVideos(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  if (!searchAvailable()) throw new Error('Search needs a YouTube API key. You can still paste a video link.')
  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoEmbeddable: 'true',
    maxResults: '12',
    safeSearch: 'moderate',
    q: query,
    key: YOUTUBE_API_KEY,
  })
  const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`, { signal })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { errors?: Array<{ reason?: string }> } } | null
    const reason = body?.error?.errors?.[0]?.reason
    if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') throw new Error('The daily search limit is used up. Paste a video link instead, or try tomorrow.')
    if (res.status === 403 || res.status === 400) throw new Error('The YouTube API key was rejected. Check that it is enabled for this site.')
    throw new Error(`Search failed (${res.status}). Try again.`)
  }
  const data = (await res.json()) as { items?: ApiItem[] }
  return (data.items ?? [])
    .filter((i) => i.id?.videoId)
    .map((i) => ({
      id: i.id!.videoId!,
      title: decodeEntities(i.snippet?.title ?? ''),
      channel: decodeEntities(i.snippet?.channelTitle ?? ''),
      thumbnail: i.snippet?.thumbnails?.medium?.url ?? i.snippet?.thumbnails?.default?.url ?? `https://i.ytimg.com/vi/${i.id!.videoId}/mqdefault.jpg`,
    }))
}
