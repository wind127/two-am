import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { drawSky } from '../public/sky.js'

function paint(w, h) {
  const ctx = createCanvas(w, h).getContext('2d')
  drawSky(ctx, w, h)
  return ctx.getImageData(0, 0, w, h).data
}

test('sky has a visible moon and brighter horizon on mobile and desktop', () => {
  for (const [w, h] of [
    [375, 812],
    [768, 768],
    [1280, 720],
  ]) {
    const data = paint(w, h)
    let moon = 0
    const bands = [0, 0, 0]
    for (let y = 0; y < h; ++y) {
      for (let x = 0; x < w; ++x) {
        const i = (y * w + x) * 4
        if (data[i + 3] !== 255) assert.fail(`transparent pixel at ${x},${y}`)
        const luma = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722
        if (y < h * 0.3 && x > w * 0.7 && luma > 190) moon++
        if (y < h * 0.1) bands[0] += luma
        if (y >= h * 0.45 && y < h * 0.55) bands[1] += luma
        if (y >= h * 0.9) bands[2] += luma
      }
    }
    assert.ok(moon > 40, `${w}×${h} has too little moonlight`)
    assert.ok(bands[1] > 1.5 * Math.max(bands[0], bands[2]), 'horizon contrast')
  }
})

test('city is reproducible and ignores empty canvas sizes on resize', () => {
  const first = paint(400, 240)
  const ctx = createCanvas(400, 240).getContext('2d')
  ctx.fillStyle = '#124578'
  drawSky(ctx, 0, 240)
  drawSky(ctx, 400, 0)
  assert.ok(ctx.getImageData(0, 0, 400, 240).data.every(x => x === 0))
  drawSky(ctx, 400, 240)
  assert.equal(ctx.fillStyle, '#124578')
  assert.deepEqual(ctx.getImageData(0, 0, 400, 240).data, first)
})
