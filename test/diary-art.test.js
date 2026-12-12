import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { drawDistrict, drawEnvelope } from '../public/diary-art.js'

function pixels(canvas) {
  return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
}
function district(counts, selected) {
  const canvas = createCanvas(264, 116)
  drawDistrict(canvas, counts, selected)
  return pixels(canvas)
}
function at(image, x, y) {
  const offset = 4 * (x + y * 264)
  return Array.from(image.subarray(offset, offset + 3))
}

test('each tower lights one window per visible resident, then saturates at sixteen', () => {
  const heights = [45, 32, 43, 48, 39, 44]
  for (const n of [0, 1, 7, 12, 15, 16, 120]) {
    const counts = Object.freeze(heights.map((_, i) => (i % 2 === 0 ? n : Math.max(0, n - 3))))
    const image = district(counts, 2)
    heights.forEach((roof, i) => {
      const pitch = Math.floor((87 - roof - 4) / 4)
      let lit = 0
      for (let r = 0; r < 4; r++)
        for (let c = 0; c < 4; c++) {
          const [red, green] = at(image, 11 + i * 44 + c * 7, roof + 6 + r * pitch)
          if (red > 220 && green > 210) lit++
        }
      assert.equal(lit, Math.min(16, counts[i]), 'district ' + i)
    })
  }
})

test('selection stays legible in an empty city and multiple paints leave no ghost lights', () => {
  const canvas = createCanvas(264, 116)
  const empty = Object.freeze(Array(6).fill(0))
  for (let i = 0; i < 6; i++) {
    drawDistrict(canvas, [15, 1, 2, 3, 5, 8], (i + 1) % 6)
    drawDistrict(canvas, empty, i)
    const img = pixels(canvas)
    assert.deepEqual(img, district(empty, i))
    assert.ok(img.every((v, j) => j % 4 !== 3 || v === 255))
    for (let j = 0; j < 6; j++) assert.equal(at(img, 22 + j * 44, 87)[0] === 255, i === j)
    const top = [29, 17, 25, 25, 23, 20][i]
    assert.deepEqual(at(img, 22 + i * 44, top - 10), [255, 246, 215])
  }
})

test('a future letter changes both the envelope and clock when it becomes readable', () => {
  const canvas = createCanvas(264, 88)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#121232'
  ctx.translate(3, 4)
  drawEnvelope(canvas)
  const sealed = pixels(canvas)
  drawEnvelope(canvas, true)
  const opened = pixels(canvas)
  const difference = (x, y, w, h) => {
    let count = 0
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        const k = 4 * (i + 264 * j)
        if (Math.abs(sealed[k] - opened[k]) + Math.abs(sealed[k + 1] - opened[k + 1]) > 50) count++
      }
    return count
  }
  assert.ok(difference(80, 8, 100, 70) > 1500)
  assert.ok(difference(190, 32, 26, 24) > 7)
  assert.equal(difference(0, 0, 49, 87), 0, 'sky and moon keep their position')
  drawEnvelope(canvas, false)
  assert.deepEqual(pixels(canvas), sealed)
  assert.equal(ctx.fillStyle, '#121232')
  const transform = ctx.getTransform()
  assert.deepEqual([transform.e, transform.f], [3, 4])
})
