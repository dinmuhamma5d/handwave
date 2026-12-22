import { describe, expect, it } from 'vitest'
import { formatTime, parseStartSeconds, parseYouTubeId, watchUrl } from '../youtubeUrl'

describe('parseYouTubeId', () => {
  it.each([
    ['dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=42s', 'dQw4w9WgXcQ'],
    ['youtube.com/watch?feature=share&v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?si=abc', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/live/dQw4w9WgXcQ?feature=share', 'dQw4w9WgXcQ'],
    ['https://music.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
  ])('%s', (input, id) => expect(parseYouTubeId(input)).toBe(id))

  it.each(['', 'cats playing piano', 'https://vimeo.com/123456', 'https://youtube.com/watch?v=short', 'https://evil.com/watch?v=dQw4w9WgXcQ'])(
    'rejects %s',
    (input) => expect(parseYouTubeId(input)).toBeNull(),
  )
})

describe('time helpers', () => {
  it('parses start times', () => {
    expect(parseStartSeconds('https://youtu.be/dQw4w9WgXcQ?t=90')).toBe(90)
    expect(parseStartSeconds('https://youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s')).toBe(90)
    expect(parseStartSeconds('https://youtube.com/watch?v=dQw4w9WgXcQ')).toBe(0)
  })
  it('formats durations', () => {
    expect(formatTime(0)).toBe('0:00')
    expect(formatTime(75.9)).toBe('1:15')
    expect(formatTime(3725)).toBe('1:02:05')
    expect(formatTime(NaN)).toBe('0:00')
  })
  it('builds watch links', () => {
    expect(watchUrl('dQw4w9WgXcQ', 61.7)).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=61s')
  })
})
