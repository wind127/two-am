import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { drawWeather, weatherNames } from '../public/weather.js'
import { drawRoom } from '../public/room-art.js'
import { photoPages, postcard } from '../public/postcard.js'
import { seeds } from '../scripts/seeds.js'

test('panoramas keep real floor numbers and paginate only occupied floors', () => {
  assert.deepEqual(photoPages([]), [])
  assert.deepEqual(photoPages([{ id: 20 }, { id: 19 }]), [[7]])
  assert.deepEqual(photoPages([{ id: 1 }, { id: 26 }, { id: 21 }]), [[9, 7, 1]])
  const rooms = Array.from({ length: 21 }, (_, i) => ({ id: i * 6 + 19 }))
  const pages = photoPages(rooms)
  assert.deepEqual(pages[0], [47])
  assert.equal(pages[1].length, 20)
  assert.equal(pages[1].at(-1), 7)
})

function sky(weather, w, h, frame) {
  const ctx = createCanvas(w, h).getContext('2d')
  ctx.fillStyle = '#151338'
  ctx.fillRect(0, 0, w, h)
  drawWeather(ctx, w, h, weather, frame)
  return ctx.getImageData(0, 0, w, h).data
}

function difference(a, b, start = 0, end = a.length) {
  let count = 0
  for (let i = start; i < end; i += 4) {
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) count++
  }
  return count
}

test('weather has a repeatable still frame and visible motion on wide and narrow screens', () => {
  assert.deepEqual(Object.keys(weatherNames), ['clear', 'rain', 'snow', 'storm', 'meteor'])
  for (const [w, h] of [
    [195, 422],
    [720, 450],
  ]) {
    const clear = sky('clear', w, h)
    assert.deepEqual(clear, sky('unknown', w, h))
    for (const weather of ['rain', 'snow', 'storm', 'meteor']) {
      const still = sky(weather, w, h)
      assert.deepEqual(still, sky(weather, w, h, 0))
      assert.ok(difference(clear, still) > 50, weather)
      const next = sky(weather, w, h, 6)
      assert.ok(difference(still, next) > 12, weather)
      // On phones the building covers most pixels below the roof.
      if (w < 350) assert.ok(difference(still, next, 0, 4 * w * 96) > 4, weather + ' above the roof')
    }
  }
})

test('weather respects the canvas bounds, preserves state and skips empty canvases', () => {
  for (const weather of Object.keys(weatherNames)) {
    const ctx = createCanvas(178, 206).getContext('2d')
    ctx.translate(3, 3)
    ctx.fillStyle = '#ddaabb'
    ctx.globalAlpha = 0.5
    drawWeather(ctx, 0, 101, weather, 15)
    drawWeather(ctx, 173, 0, weather, 15)
    assert.ok(ctx.getImageData(0, 0, 178, 206).data.every((x) => x === 0))
    drawWeather(ctx, 172, 200, weather, 32)
    assert.equal(ctx.fillStyle, '#ddaabb')
    assert.ok(Math.abs(ctx.globalAlpha - 0.5) < 0.005)
    const { e, f } = ctx.getTransform()
    assert.deepEqual([e, f], [3, 3])
    const data = ctx.getImageData(0, 0, 178, 206).data
    for (let y = 0; y < 206; y++)
      for (let x = 0; x < 178; x++) {
        if (x >= 3 && y >= 3 && x < 175 && y < 203) continue
        if (data[(x + y * 178) * 4 + 3] !== 0) assert.fail(weather + ' leaked past bounds')
      }
  }
})

test('thunder is confined to local pixels with no screen-wide flash', () => {
  let previous
  for (let t = 0; t <= 120; t += 4) {
    const data = sky('storm', 195, 422, t)
    let sum = 0
    for (let i = 0; i < data.length; i += 4)
      sum += data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722
    const mean = (sum * 4) / data.length
    if (previous !== undefined) assert.ok(Math.abs(previous - mean) < 1, 'abrupt luminance shift')
    previous = mean
  }
})

function room(options, frame = 0) {
  const ctx = createCanvas(160, 104).getContext('2d')
  drawRoom(ctx, { ...seeds[16], ...options }, frame)
  return ctx.getImageData(0, 0, 160, 104).data
}

test('each earned item is animated and stays inside the mirrored sideboard bay', () => {
  for (let layout = 0; layout < 3; layout++) {
    const versions = Array.from({ length: 7 }, (_, decor) => room({ layout, decor }))
    for (const decor of [4, 5, 6]) {
      const pixels = versions[decor]
      for (let index = 0; index < decor; index++)
        assert.ok(
          difference(pixels, versions[index]) > 260,
          'item ' + decor + ' lacks a distinct silhouette'
        )
      const next = room({ layout, decor }, 7)
      let moving = 0
      for (let y = 0; y < 104; y++)
        for (let x = 0; x < 160; x++) {
          const i = (x + y * 160) * 4
          const u = layout === 1 ? 159 - x : x
          if (u >= 118 && u < 159 && y >= 14 && y < 57) {
            moving += difference(pixels, next, i, i + 4)
          } else if (difference(pixels, versions[2], i, i + 4)) {
            // The old fish tank has a picture starting at y=12.
            if (y >= 12 && y < 14 && u >= 128 && u < 150) continue
            assert.fail('item ' + decor + ' overlaps existing room at ' + x + ',' + y)
          }
        }
      assert.ok(moving > 0, 'item ' + decor + ' does not move')
    }
  }
})

test('the view through a room window changes with the sky, never the pet or floor', () => {
  const base = room({})
  assert.deepEqual(base, room({ weather: 'clear' }))
  for (const weather of ['rain', 'snow', 'storm', 'meteor']) {
    const changed = room({ weather })
    assert.ok(difference(base, changed) > 3, weather)
    assert.equal(difference(base, changed, 160 * 75 * 4), 0)
  }
})

test('postcards preserve old skies, compose the chosen weather and keep gaps in floor numbering', async (t) => {
  const labels = []
  const originalDocument = globalThis.document
  t.after(() => {
    if (originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
  })
  globalThis.document = {
    fonts: { load: async () => {} },
    createElement: () => {
      const canvas = createCanvas(1, 1)
      const ctx = canvas.getContext('2d')
      const draw = ctx.fillText.bind(ctx)
      ctx.fillText = (s, ...args) => {
        labels.push(s)
        draw(s, ...args)
      }
      return canvas
    },
  }
  const data = {
    rooms: [{ ...seeds[16], id: 20, name: '楼上', decor: 5, demo: false }],
    online: 1,
    capturedAt: 1700000000000,
  }
  const legacy = await postcard(data)
  assert.equal(legacy.width, 1344)
  assert.equal(legacy.height, 824)
  assert.equal(labels.filter((s) => s === '窗帘已拉上').length, 2)
  assert.ok(labels.includes('702'))
  assert.ok(!labels.some((s) => s.includes('示例')))
  assert.equal(
    labels.some((s) => s.includes('晴夜')),
    false
  )
  const newer = await postcard({ ...data, weather: 'snow' }, 20)
  assert.equal(newer.height, 1604)
  assert.ok(labels.some((s) => s.includes('落雪')))
  assert.equal(data.rooms[0].weather, undefined)
  const again = await postcard({ ...data, weather: 'snow' }, 20)
  const clear = await postcard({ ...data, weather: 'clear' }, 20)
  const crop = (canvas) => canvas.getContext('2d').getImageData(0, 0, 100, 100).data
  assert.deepEqual(crop(newer), crop(again))
  assert.ok(difference(crop(clear), crop(newer)) > 50)
})
