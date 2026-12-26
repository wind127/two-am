import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { personality, portrait } from '../public/portrait.js'
import { seeds } from '../scripts/seeds.js'

const stats = Object.freeze({
  from: '2026-12-06',
  to: '2026-12-12',
  days: 1,
  sent: 0,
  received: 0,
  replies: 0,
  answered: 0,
  stars: 0,
})
const room = Object.freeze({ ...seeds[15], decor: 4, weather: 'meteor' })

function installCanvas(t) {
  const previous = globalThis.document
  const labels = []
  t.after(() => {
    if (previous === undefined) delete globalThis.document
    else globalThis.document = previous
  })
  globalThis.document = {
    fonts: {
      load: async () => {
        throw new Error('offline')
      },
    },
    createElement(tag) {
      assert.equal(tag, 'canvas')
      const image = createCanvas(1, 1)
      const ctx = image.getContext('2d')
      const text = ctx.fillText.bind(ctx)
      ctx.fillText = (label, x, y, size) => {
        labels.push(label)
        assert.ok(ctx.font.includes('sans-serif'))
        assert.ok(x - size / 2 >= 0 && x + size / 2 <= 240 && y > 0 && y < 320)
        text(label, x, y, size)
      }
      return image
    },
  }
  return labels
}

test('portrait chooses an explainable nickname from the most recent week, including a quiet first visit', () => {
  const cases = [
    [{ days: 0 }, '夜色漫游者'],
    [{}, '夜色漫游者'],
    [{ days: 2 }, '窗边旅人'],
    [{ days: 5, received: 3 }, '月光收藏家'],
    [{ received: 2 }, '潮汐听众'],
    [{ sent: 1 }, '深海投信人'],
    [{ sent: 1, stars: 1 }, '星光收藏家'],
    [{ sent: 1, received: 1, replies: 1, stars: 1 }, '晚安回信员'],
  ]
  for (const [changes, expected] of cases) {
    const result = personality({ ...stats, ...changes })
    assert.equal(result.title, expected)
    assert.ok(result.reason && result.desc)
    assert.deepEqual(result, personality({ ...stats, ...changes, answer: 'private' }))
  }
})

test('portrait draws an anonymous 3:4 card with the true counts and inclusive date range, even offline', async (t) => {
  const labels = installCanvas(t)
  const selected = { ...room }
  for (const key of ['name', 'message', 'id', 'knocks', 'owner'])
    Object.defineProperty(selected, key, {
      enumerable: true,
      get() {
        assert.fail('private field accessed: ' + key)
      },
    })
  const data = Object.freeze({
    ...stats,
    days: 5,
    sent: 12,
    received: 8,
    replies: 3,
    answered: 6,
    stars: 2,
  })
  const canvas = await portrait(data, selected)
  assert.deepEqual([canvas.width, canvas.height], [960, 1280])
  assert.ok(labels.includes('2026.12.06 – 12.12'))
  assert.deepEqual(labels.slice(labels.indexOf('5天'), -2), [
    '5天',
    '到访',
    '12',
    '投瓶',
    '8',
    '收信',
    '3',
    '回信',
    '2',
    '获星',
  ])
  assert.ok(!labels.includes('6'), 'incoming replies must not replace outgoing replies')
  const ctx = canvas.getContext('2d')
  const lights = Array.from(
    { length: 7 },
    (_, i) => ctx.getImageData((60 + i * 20) * 4, 84 * 4, 1, 1).data[0] > 200
  )
  assert.deepEqual(lights, [true, true, true, true, true, false, false])
  // The date pair must explicitly show both years during a New Year week.
  await portrait({ ...stats, to: '2027-01-01' }, room)
  assert.ok(labels.includes('2026.12.26 – 2027.01.01'))
})

test('the card keeps the decoration and sky but no identity, profile text or current presence', async (t) => {
  installCanvas(t)
  const sample = async (r, s = stats) => {
    const card = await portrait(s, r)
    return card.getContext('2d').getImageData(0, 0, 960, 1280).data
  }
  const original = await sample(room)
  assert.deepEqual(
    original,
    await sample({ ...room, id: 734, name: 'private', message: 'secret', lit: false })
  )
  assert.deepEqual(
    original,
    await sample(room, { ...stats, replies: undefined, to: undefined, endDate: stats.to, replied: 0 })
  )
  assert.notDeepEqual(original, await sample({ ...room, decor: 5 }))
  assert.notDeepEqual(original, await sample({ ...room, weather: 'snow' }))
})

test('missing date, invalid date or partial count data cannot produce a fabricated export', async () => {
  for (const changes of [
    { to: undefined },
    { to: '2026-02-30' },
    { days: 8 },
    { sent: -1 },
    { received: 0.5 },
    { replies: undefined },
    { stars: '1' },
  ]) {
    await assert.rejects(portrait({ ...stats, ...changes }, room), /日期|截止日|数据/)
  }
})
