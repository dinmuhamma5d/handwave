import { describe, expect, it } from 'vitest'
import fixtures from './fixtures/hands.json'
import { classifyHand } from '../gestureRecognition'
import { processLandmarks } from '../landmarkProcessor'

/**
 * Landmarks captured by running the real MediaPipe Hand Landmarker (in Chrome)
 * on MediaPipe's public test photos. Guards the finger-state thresholds
 * against real hand geometry rather than synthetic data.
 */
type Fixture = { aspect: number; landmarks: number[][] | null }
const data = fixtures as Record<string, Fixture>

function classify(name: string) {
  const f = data[name]
  if (!f.landmarks) throw new Error(`no hand in ${name}`)
  const hand = processLandmarks(f.landmarks.map(([x, y, z]) => ({ x, y, z, visibility: 0 })), f.aspect, 0)!
  return { gesture: classifyHand(hand, false), hand }
}

describe('real hand photos', () => {
  it.each([
    ['pointing_up', 'point'],
    ['pointing_up_rotated', 'point'],
    ['victory', 'two_finger'],
    ['fist', 'fist'],
    ['right_hands', 'open_palm'],
    ['left_hands', 'open_palm'],
  ])('%s → %s', (name, expected) => {
    const { gesture, hand } = classify(name)
    expect(gesture, JSON.stringify({ fingers: hand.fingers, ext: hand.extension, pinch: hand.pinchRatio })).toBe(expected)
  })

  it('a thumbs-up is not mistaken for a pause fist', () => {
    expect(classify('thumb_up').gesture).not.toBe('fist')
  })
})
