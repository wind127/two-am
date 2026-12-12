import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { drawRoom } from '../public/room-art.js'

const base = { theme: 0, layout: 0, activity: 0, pet: 0, decor: 0, avatar: 0, lit: true }

function paint(overrides = {}, frame = 0) {
  const ctx = createCanvas(160, 104).getContext('2d')
  drawRoom(ctx, Object.freeze({ ...base, ...overrides }), frame)
  return ctx.getImageData(0, 0, 160, 104).data
}

function meanLuma(data) {
  let sum = 0
  for (let i = 0; i < data.length; i += 4) {
    sum += data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722
  }
  return sum / (data.length / 4)
}

function changedPixels(a, b) {
  let count = 0
  for (let i = 0; i < a.length; i += 4) {
    const delta = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
    if (delta > 32) count++
  }
  return count
}

test('rooms fill their tile without touching neighbouring windows or leaking transforms', () => {
  for (const layout of [0, 1, 2]) {
    const ctx = createCanvas(324, 212).getContext('2d')
    ctx.translate(2, 2)
    ctx.scale(2, 2)
    ctx.fillStyle = '#124578'
    drawRoom(ctx, { ...base, layout })
    assert.equal(ctx.fillStyle, '#124578')
    const { a, d, e, f } = ctx.getTransform()
    assert.deepEqual([a, d, e, f], [2, 2, 2, 2])
    const rgba = ctx.getImageData(0, 0, 324, 212).data
    for (let y = 0; y < 212; y++) {
      for (let x = 0; x < 324; x++) {
        const inside = x >= 2 && x < 322 && y >= 2 && y < 210
        assert.equal(rgba[(x + y * 324) * 4 + 3], inside ? 255 : 0)
      }
    }
  }
})

test('all themes keep night details visible and have a clear lights-out state', () => {
  for (let theme = 0; theme < 6; theme++) {
    const room = { theme, layout: theme % 3, activity: theme % 5, decor: theme % 4 }
    const day = meanLuma(paint(room)),
      night = meanLuma(paint({ ...room, lit: false }))
    assert.ok(night > 20 && day > night * 1.6, `theme ${theme} lit ${day} unlit ${night}`)
  }
  assert.deepEqual(paint({ avatar: 0, lit: false }), paint({ avatar: 3, lit: false }))
})

test('customization choices visibly change the thumbnail, including each pet and avatar', () => {
  const options = { theme: 6, layout: 3, activity: 5, pet: 4, decor: 4, avatar: 4 }
  for (const [key, count] of Object.entries(options)) {
    const variants = Array.from({ length: count }, (_, i) => paint({ [key]: i }))
    for (let i = 1; i < count; ++i) {
      for (let j = 0; j < i; ++j) {
        assert.ok(changedPixels(variants[i], variants[j]) >= 100, `${key} ${i} vs ${j}`)
      }
    }
  }
})

test('a 12-frame loop animates without randomness between renders', () => {
  const options = { activity: 2, pet: 1, decor: 2 }
  const frames = Array.from({ length: 12 }, (_, i) => paint(options, i))
  assert.deepEqual(frames[0], paint(options, 0))
  for (let i = 0; i < 12; ++i) {
    const delta = changedPixels(frames[i], frames[(i + 1) % 12])
    assert.ok(delta > 10 && delta < 160 * 104 * 0.2, `frame ${i} changed ${delta} pixels`)
  }
})
