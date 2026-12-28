// A rooftop overlooking the canal. The same original pixel scene is animated
// in the launch reel. Only the printed figures represent a measurement.
import { t } from './i18n.js'

const ink = '#11132f'
const milk = '#fff1d3'
const amber = '#ffd183'
const mint = '#92edd2'
const violet = '#c7c2ee'
const moodLabels = () => t(
  ['想念', '赶工', '晚睡', '放空', '期待', '休息'],
  ['Miss', 'Work', 'Stay', 'Drift', 'Hope', 'Rest'],
)
const accents = ['#ff9fba', '#ffca72', '#bba6ff', '#83d5ff', '#91ecb9', '#ffad7e']

function noise(seed) {
  let value = seed
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return value / 4294967296
  }
}

function brushes(ctx) {
  function block(x, y, w, h, paint) {
    ctx.fillStyle = paint
    ctx.fillRect(Math.round(x), Math.round(y), w, h)
  }
  function text(value, x, y, size, color, maxWidth, align = 'left') {
    ctx.fillStyle = color
    ctx.font = size + 'px Pixel, "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillText(value, x, y, maxWidth)
  }
  function halo(x, y, r, paint) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, paint)
    g.addColorStop(1, paint.slice(0, 7) + '00')
    block(x - r, y - r, r * 2, r * 2, g)
  }
  function sparkle(x, y, c = milk) {
    block(x - 3, y, 7, 1, c)
    block(x, y - 3, 1, 7, c)
    block(x - 1, y - 1, 3, 3, c)
    block(x, y, 1, 1, 'white')
  }
  return { block, text, halo, sparkle }
}

// Streetlights and reflected moonlight are scenery. Apartment windows start
// dark, then light up in a stable order unrelated to room or account IDs.
function towers() {
  const random = noise(42)
  const blocks = []
  const windows = []
  function tower(x, y, w, pitch, cols, shade, trim) {
    const tile = { x, y, w, shade, trim, windows: [] }
    blocks.push(tile)
    const width = Math.max(1, Math.floor((w - 3) / cols) - 2)
    const height = pitch > 7 ? 5 : pitch > 4 ? 3 : 2
    for (let j = y + 5; j < 215 - height; j += pitch) {
      for (let i = 0; i < cols; i++) {
        const cell = {
          x: x + 2 + i * (width + 2),
          y: j,
          w: width,
          h: height,
          key: random(),
          tone: random(),
        }
        tile.windows.push(cell)
        windows.push(cell)
      }
    }
  }
  for (let x = 0; x < 360; ) {
    const w = 7 + Math.floor(12 * random())
    const y = 164 + Math.floor(29 * random())
    tower(x, y, w, 5, w >= 14 ? 3 : 2, '#565087', '#cb869b')
    x += w
  }
  const side = (x, y, w, n) => tower(x, y, w, 7, n, '#383565', '#9e70a2')
  side(35, 139, 28, 5)
  side(65, 161, 17, 3)
  side(110, 175, 21, 3)
  side(134, 153, 21, 3)
  side(155, 179, 24, 4)
  side(216, 162, 22, 3)
  side(255, 172, 27, 4)
  side(294, 145, 21, 3)
  side(310, 136, 21, 3)
  const front = (x, y, w, n) => tower(x, y, w, 10, n, '#242348', '#726096')
  front(-4, 124, 34, 4)
  front(29, 176, 31, 4)
  front(70, 151, 38, 5)
  front(108, 193, 20, 2)
  front(272, 182, 33, 4)
  front(303, 166, 23, 3)
  front(326, 116, 36, 4)
  windows.sort((a, b) => a.key - b.key).forEach((cell, i) => {
    cell.rank = i
  })
  return blocks
}

const blocks = towers()

// Draw in 360 × 284 logical pixels, aligned to integer steps so the image
// stays crisp on a 3× export. Time is in seconds and never read from a clock.
export function drawLightScene(ctx, { lights, seconds = 0 }) {
  const { block, halo, sparkle } = brushes(ctx)
  const random = noise(525600)
  ctx.save()
  const sky = ctx.createLinearGradient(0, 0, 0, 211)
  for (const [p, c] of [
    [0, '#0c112d'],
    [0.42, '#242656'],
    [0.68, '#554b91'],
    [0.85, '#b36d9a'],
    [1, '#ffc68e'],
  ])
    sky.addColorStop(p, c)
  block(0, 0, 360, 230, sky)

  for (let i = 0; i < 230; i++) {
    const x = Math.floor(360 * random())
    const y = Math.floor(183 * random())
    const blink = 0.5 + 0.5 * Math.sin(2 * seconds + 9 * i)
    ctx.globalAlpha = (x < 206 && y < 127 ? 0.22 : 0.7) * (0.4 + 0.6 * blink)
    block(x, y, 1, 1, i % 2 ? '#fffdf7' : '#badbff')
  }
  ctx.globalAlpha = 1
  for (const [i, [x, y]] of [[176, 47], [225, 77], [339, 54], [215, 134], [69, 131]].entries()) {
    halo(x, y, 10, '#b7cdff45')
    if (Math.sin(2 * seconds + i) > -0.52) sparkle(x, y, i % 2 ? violet : milk)
    else block(x - 1, y - 1, 3, 3, milk)
  }

  const moonX = 274,
    moonY = 97
  halo(moonX, moonY, 96, '#ff917955')
  halo(moonX, moonY, 62, '#ffcb9090')
  for (let y = -33; y <= 33; y++) {
    const r = Math.round(Math.sqrt(33.1 ** 2 - y * y))
    block(moonX - r, moonY + y, 2 * r + 1, 1, y < -8 ? '#fff4c8' : y < 14 ? '#ffdfa0' : '#ffc68e')
  }
  for (const [x, y, l] of [[252, 88, 5], [256, 80, 9], [262, 87, 3], [284, 103, 10], [291, 94, 4], [276, 112, 5]]) {
    block(x, y, l, 2, '#de866d52')
    block(x + 1, y - 1, l - 2, 4, '#de866d45')
  }

  for (let i = 0; i < 15; i++) {
    const x = ((random() * 540 + seconds * (1 + (i % 3))) % 540) - 95
    const y = 104 + Math.floor(random() * 55)
    const length = 26 + Math.floor(random() * 50)
    const color = i % 3 ? '#8872b292' : '#ffd3b473'
    block(x, y, length, 2, color)
    block(x + 10, y - 2, Math.floor(length / 2), 2, color)
    block(x + 18, y - 3, Math.floor(length / 4), 1, color)
  }
  // A single shooting star crosses the sky above the moon.
  const head = (seconds + 0.43) % 7
  if (head < 1.3) {
    for (let i = 0; i < 22; i++) {
      const t = head - i / 53
      if (t < 0 || t > 0.87) continue
      ctx.globalAlpha = (1 - i / 22) * Math.sin((Math.PI * t) / 0.87)
      const x = Math.round(307 - t * 122)
      const y = Math.round(21 + t * 57)
      if (i === 0) sparkle(x, y)
      else block(x, y, 3, 1, i < 8 ? milk : '#ffbabe')
    }
    ctx.globalAlpha = 1
  }

  // Far rail of the bridge, rooftop water tanks and radio masts.
  for (const [x, y, h] of [[45, 139, 13], [143, 153, 20], [267, 172, 25], [336, 116, 24], [84, 151, 8]]) {
    block(x, y - h, 1, h, '#41315e')
    block(x - 2, y - 7, 5, 7, '#433365')
    block(x - 5, y - 3, 12, 3, '#35355f')
    block(x - 1, y - h, 3, 2, Math.sin(seconds * 3 + x) > -0.2 ? '#ff8c8e' : '#834461')
  }
  block(188, 121, 1, 74, '#453668')
  for (let j = 0; j < 60; j++) {
    const dx = Math.floor((j * j) / 455)
    block(188 - dx, 143 + j, 2, 1, '#553b73')
    block(188 + dx, 143 + j, 2, 1, '#553b73')
    if (j % 6 === 4) block(188 - dx, 143 + j, dx * 2 + 1, 1, '#553b73')
    if (j % 4 === 1) block(188, 143 + j, 1, 1, '#ffcb95')
  }
  for (const [y, w] of [[140, 8], [159, 12], [164, 10]]) {
    block(189 - w / 2, y, w, 4, '#3e3463')
    block(189 - w / 2, y + 1, w - 1, 1, '#ffd68a')
  }
  halo(188, 121, 4, '#ffb0766e')
  block(188, 120, 2, 2, '#ff968d')

  for (const tile of blocks) {
    const { x, y, w, shade, trim } = tile
    block(x + 3, y - 3, Math.floor(w / 2), 3, shade)
    block(x, y, w, 217 - y, shade)
    block(x, y, w, 1, trim)
    block(x + w - 3, y + 1, 3, 215 - y, '#17162d57')
    for (const c of tile.windows) {
      const lit = c.rank < lights
      const warm = c.tone < 0.8
      const color = warm ? (c.tone < 0.5 ? '#ffcc7f' : '#ff9775') : '#9adeeb'
      const glass = shade === '#242348' ? '#3a3a6a' : '#8980ce53'
      if (lit && c.h > 2) halo(c.x + 2, c.y + 2, c.h + 2, color + '80')
      block(c.x, c.y, c.w, c.h, lit ? color : glass)
      if (c.h > 3) {
        block(c.x, c.y, c.w, 1, lit ? '#ffefc3' : '#554c7b')
        block(c.x + 2, c.y, 1, c.h, '#38234494')
        if (c.tone > 0.41) block(c.x, c.y + 3, c.w - 1, 2, '#0d103685')
      }
    }
  }

  // Water and rippling pools of reflected light.
  const water = ctx.createLinearGradient(0, 216, 0, 284)
  water.addColorStop(0, '#574775')
  water.addColorStop(0.4, '#302f5a')
  water.addColorStop(1, '#151937')
  block(0, 216, 360, 68, water)
  for (let i = 0; i < 380; i++) {
    const y = 219 + Math.floor(55 * random())
    const x = random() * 360 + 3 * Math.sin(seconds * 2 + y)
    block(x, y, 2 + Math.floor(8 * random()), 1, i % 3 ? '#1d265469' : '#bca1fa40')
  }
  for (const [x, color] of [[56, '#a099ff'], [115, '#ffac80'], [189, '#ffbca1'], [275, '#ffce81'], [308, '#85cafe']]) {
    for (let j = 0; j < 58; j++) {
      const y = 217 + Math.floor(random() * 38)
      const width = x === moonX ? 50 : 28
      const dx = (random() - 0.5) * width + 3 * Math.sin(y + seconds * 2)
      ctx.globalAlpha = (0.2 + 0.7 * random()) * (1 - (y - 217) / 43)
      block(x + dx, y, 1 + Math.floor(random() * 12), 1, color)
    }
    ctx.globalAlpha = 1
  }
  // Elevated train crossing the canal, with a lit driver's cab.
  for (let x = 5; x < 360; x += 42) {
    block(x, 208, 6, 13, '#232143')
    block(x - 2, 208, 10, 4, '#2f2852')
  }
  block(0, 205, 360, 5, '#221f46')
  block(0, 206, 360, 1, '#7c6390')
  for (let x = 6; x < 360; x += 14) block(x, 206, 2, 1, '#ffbe83')
  const trainX = Math.round(((seconds * 20 + 230) % 508) - 134)
  for (let c = 0; c < 4; c++) {
    const x = trainX + 32 * c
    block(x, 199, 31, 6, '#a48194')
    block(x + 2, 198, 27, 1, '#cfabb2')
    block(x, 203, 31, 1, '#e27471')
    for (let i = 1; i < 29; i += 5)
      block(x + i, 200, 3, 2, i === 11 ? '#554975' : '#ffde99')
  }
  halo(trainX + 127, 201, 8, '#ffe09780')
  block(trainX + 126, 201, 2, 2, '#fff9e4')

  // A handrail close to the viewer, trailing leaves and a rooftop cat.
  for (let x = 0; x < 360; x += 44) block(x + 4, 264, 4, 18, ink)
  block(0, 262, 360, 5, ink)
  block(0, 262, 360, 1, '#92739a')
  for (let x = -20; x < 380; x += 20) {
    const y = 271 + Math.round(2 * Math.sin(x))
    block(x, y, 17, 3, ink)
    block(x - 4, y + 2, 26, 15, ink)
    if (x < 80 || x > 279) {
      for (let j = 0; j < 26; j++) {
        const px = x + Math.floor(random() * 26)
        const py = y - 4 - Math.floor(random() * (x < 30 || x > 320 ? 21 : 11))
        block(px, py, 2, 280 - py, ink)
        block(px - 2, py, 5, 4, '#222040')
        block(px, py - 1, 4, 2, j % 6 ? '#373259' : '#977294')
      }
    }
  }
  const bob = Math.round(0.55 * Math.sin(seconds * 2))
  block(99, 233 + bob, 18, 13, ink)
  block(97, 236 + bob, 22, 8, ink)
  for (let j = 0; j < 8; j++) {
    block(99, 227 + j + bob, 1 + j, 1, ink)
    block(116 - j, 227 + j + bob, 1 + j, 1, ink)
  }
  block(98, 233 + bob, 1, 4, '#ffc997')
  block(117, 232 + bob, 1, 5, '#ffb178')
  block(102, 244, 12, 6, ink)
  block(100, 248, 16, 14, ink)
  block(97, 253, 21, 10, ink)
  block(114, 248, 2, 6, '#553256')
  block(116, 253, 2, 6, '#623151')
  block(100, 245 + bob, 16, 2, '#ed835c')
  block(113, 246 + bob, 2, 2, '#ffde88')
  for (let i = 0; i < 25; i++) {
    const k = i / 24
    const y = 258 - Math.round(k * (6 + 5 * Math.sin(seconds * 2)) + Math.sin(k * 6.28) * 5)
    block(98 - i, y, 4, 4, ink)
  }
  // Storm lantern resting on the right. The glass glows independently of
  // occupancy, so even the first resident gets a welcoming pool of light.
  halo(288, 249, 32, '#ff985887')
  block(282, 230, 13, 10, ink)
  block(284, 232, 9, 7, '#6d5379')
  block(280, 236, 17, 4, ink)
  block(282, 235, 13, 3, '#753957')
  block(281, 240, 15, 18, ink)
  block(283, 240, 11, 18, '#fc9055')
  block(284, 241, 9, 15, '#ffc15d')
  block(285, 242, 2, 9, '#ffeca9')
  block(287, 250 + bob, 4, 6, '#fffce1')
  block(280, 258, 17, 4, ink)
  block(281, 258, 15, 1, '#a25049')
  block(278, 262, 21, 1, '#f59161')
  block(0, 282, 360, 2, ink)
  ctx.restore()
}

function validNumber(n) {
  return Number.isSafeInteger(n) && n >= 0
}

// Apply the same privacy threshold to the exported card and its description.
function moodTotal(counts) {
  const total = counts?.reduce((a, b) => a + b, 0) ?? 0
  return total >= 10 ? total : 0
}

export function observationDescription({ date, online, counts, demo }) {
  const sample = demo ? t('模拟数据 · ', 'Demo data · ') : ''
  const heading = t(
    date + ' 凌晨两点，' + online + ' 位住户亮灯。',
    `${date} at 2 AM Beijing time. ${online} ${online === 1 ? 'window was' : 'windows were'} lit. `,
  )
  const labels = moodLabels()
  const details = moodTotal(counts)
    ? counts.map((n, i) => labels[i] + t(n + '人', ' ' + n)).join(t('，', ', '))
    : t('自愿公开心情的人数不足十人。', 'Fewer than ten residents shared a mood.')
  return sample + heading + details
}

export function drawObservation(canvas, { date, online, counts, demo = false }) {
  const stamp = new Date(date + 'T00:00:00Z')
  if (
    typeof date !== 'string' ||
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    !Number.isFinite(stamp.getTime()) ||
    stamp.toISOString().slice(0, 10) !== date ||
    !validNumber(online) ||
    typeof demo !== 'boolean' ||
    (counts !== null &&
      (!Array.isArray(counts) ||
        counts.length !== 6 ||
        !Array.from(counts).every(validNumber) ||
        counts.reduce((a, b) => a + b, 0) > online))
  )
    throw new Error(t('两点观察数据不完整，请稍后再试', 'The 2 AM Recap is incomplete. Try again later.'))

  canvas.width = 1080
  canvas.height = 1440
  const ctx = canvas.getContext('2d')
  ctx.save()
  ctx.scale(3, 3)
  ctx.imageSmoothingEnabled = false
  const { block, text, sparkle } = brushes(ctx)
  block(0, 0, 360, 480, ink)
  drawLightScene(ctx, { lights: online })
  sparkle(24, 24, mint)
  text(t('夜猫公寓', 'Two AM'), 35, 25, 16, mint, 66)
  if (demo) {
    block(110, 13, 73, 22, amber)
    text(t('模拟数据', 'DEMO'), 146, 25, 14, ink, 62, 'center')
  }
  const stampText = t(date.replaceAll('-', '.') + '  02:00', date + '  2 AM')
  text(stampText, 339, 25, 16, violet, 147, 'right')

  const title = [[t('凌晨两点，', "Who's still"), 67, milk], [t('还有谁没睡？', 'awake?'), 105, amber]]
  for (const [str, y, color] of title) {
    text(str, 21, y + 3, 30, '#803e5e', 187)
    text(str, 21, y, 30, color, 187)
  }

  const lights = t(online + ' 扇窗还亮着', online + (online === 1 ? ' window lit' : ' windows lit'))
  const total = moodTotal(counts)
  if (total) {
    text(lights, 21, 301, 22, milk, 170)
    text(t(total + ' 人公开心情', total + ' moods shared'), 339, 302, 16, mint, 133, 'right')
    const labels = moodLabels()
    const offset = t(42, 50)
    const span = 104 - offset
    counts.forEach((count, i) => {
      const x = 21 + 168 * (i % 2)
      const y = 339 + Math.floor(i / 2) * 32
      text(labels[i], x, y, 16, '#f0edff', offset - 7)
      block(x + offset, y - 3, span, 7, '#302d55')
      const width = count ? Math.max(1, Math.round((span * count) / total)) : 0
      if (width) block(x + offset, y - 3, width, 7, accents[i])
      text(String(count), x + 150, y, 18, accents[i], 43, 'right')
    })
  } else {
    text(lights, 180, 304, 26, amber, 308, 'center')
    for (const i of [-1, 0, 1]) sparkle(180 + i * 24, 340, i ? violet : mint)
    text(t('心情样本不足，今晚只数灯火。', 'Too few moods to show tonight.'), 180, 372, 16, violet, 310, 'center')
    text(t('也许，有人正和你看着同一轮月亮。', "Maybe we're watching the same moon."), 180, 401, 16, milk, 310, 'center')
  }

  for (let x = 21; x < 336; x += 8) block(x, 428, 4, 1, '#565280')
  const footer = t('北京时间  ·  仅统计公寓内自愿公开的心情', 'Beijing time  ·  Only moods shared by choice')
  text(footer, 180, 452, 14, violet, 318, 'center')
  ctx.restore()
  return canvas
}
