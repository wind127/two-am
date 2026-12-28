import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { drawObservation, drawLightScene, observationDescription } from '../public/observation-art.js'

const sample = { date: '2026-12-12', online: 32, counts: [2, 9, 5, 3, 1, 0] }

function render(report) {
  const canvas = createCanvas(1, 1)
  const ctx = canvas.getContext('2d')
  const labels = []
  const write = ctx.fillText.bind(ctx)
  ctx.fillText = (label, x, y, width) => {
    const offset = ctx.textAlign === 'left' ? 0 : ctx.textAlign === 'right' ? 1 : 0.5
    assert.ok(x - offset * width >= 0 && x + (1 - offset) * width <= 360)
    assert.ok(y > 0 && y < 480)
    labels.push(label)
    write(label, x, y, width)
  }
  assert.equal(drawObservation(canvas, report), canvas)
  assert.equal(canvas.width, 1080)
  assert.equal(canvas.height, 1440)
  return { labels, pixels: canvas.data() }
}

test('observation prints the actual sample, not every light as a mood or a national estimate', () => {
  const drawn = render(sample)
  assert.ok(drawn.labels.includes('2026.12.12  02:00'))
  assert.ok(drawn.labels.includes('32 扇窗还亮着'))
  assert.ok(drawn.labels.includes('20 人公开心情'))
  assert.ok(drawn.labels.some((label) => label.includes('自愿公开')))
  assert.deepEqual(drawn.labels.slice(-13, -1), [
    '想念', '2', '赶工', '9', '晚睡', '5', '放空', '3', '期待', '1', '休息', '0',
  ])
  assert.ok(!drawn.labels.includes('模拟数据'))
  const example = render({ ...sample, demo: true })
  assert.ok(example.labels.includes('模拟数据'))
  assert.notDeepEqual(drawn.pixels, example.pixels)
})

test('a small or empty sample keeps every category off the card and preserves the visible light count', () => {
  for (const online of [0, 1, 19]) {
    const { labels } = render({ ...sample, online, counts: null })
    assert.ok(labels.includes(online + ' 扇窗还亮着'))
    assert.ok(labels.some((s) => s.includes('样本不足')))
    assert.ok(!labels.some((s) => /想念|赶工|晚睡|放空|期待|休息|人公开心情/.test(s)))
  }
  const tooFew = render({ ...sample, counts: [0, 4, 2, 1, 1, 1] })
  const hidden = render({ ...sample, counts: null })
  assert.deepEqual(tooFew.pixels, hidden.pixels)
  const minimum = render({ ...sample, counts: [1, 4, 2, 1, 1, 1] })
  assert.ok(minimum.labels.includes('10 人公开心情'))
})

test('recap alt text follows the same demo labeling and minimum sample as the image', () => {
  assert.match(observationDescription(sample), /^2026-12-12.*32 位住户.*想念2人.*休息0人/)
  assert.match(observationDescription({ ...sample, demo: true }), /^模拟数据/)
  const small = observationDescription({ ...sample, counts: [0, 4, 2, 1, 1, 1] })
  assert.equal(small, observationDescription({ ...sample, counts: null }))
  assert.match(small, /不足十人/)
  assert.doesNotMatch(small, /想念|赶工|晚睡|放空|期待|休息/)
})

test('export never reads identity, free text, or private room fields and is repeatable', () => {
  const report = { ...sample }
  for (const key of ['name', 'rooms', 'message', 'user', 'id', 'owner', 'key', 'profile', 'post']) {
    Object.defineProperty(report, key, {
      enumerable: true,
      get() {
        assert.fail('unexpected field ' + key)
      },
    })
  }
  assert.deepEqual(render(sample).pixels, render(report).pixels)
})

test('invalid dates, partial counts and non-integer or contradictory observations are rejected before rendering', () => {
  for (const invalid of [
    { date: '2026-02-29' }, { date: 'not-a-date' },
    { counts: undefined }, { counts: new Array(6) }, { counts: [0, 0, 0, 0, 0] },
    { counts: [0, 0, 0, 0, -1, 1] }, { counts: [1, 1, 1, 1, '123', 1] },
    { online: 19 }, { online: 32.3 }, { online: -1, counts: null },
    { online: Infinity }, { demo: 'true' },
  ]) {
    assert.throws(() => drawObservation(null, { ...sample, ...invalid }), /观察数据/)
  }
})

test('the reel opens with dark apartments and fills the skyline with light', () => {
  function lightPixels(lights) {
    const image = createCanvas(360, 284)
    const ctx = image.getContext('2d')
    drawLightScene(ctx, { lights, seconds: 1 })
    const { data } = ctx.getImageData(0, 173, 360, 24)
    let n = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 240 && data[i + 1] > 100) n++
      assert.equal(data[i + 3], 255)
    }
    return n
  }
  const dark = lightPixels(0)
  const middle = lightPixels(250)
  assert.ok(middle > dark + 140)
  assert.ok(lightPixels(640) > middle + 200)
})
