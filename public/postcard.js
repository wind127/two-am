import { drawRoof } from './roof.js'
import { drawRoom } from './room-art.js'
import { drawSky } from './sky.js'
import { drawWeather, weatherNames } from './weather.js'

// The high-resolution canvas is always an integer multiple of the sprite grid.
const width = 672
const left = (width - 536) / 2
const ink = '#151532', wall = '#383764', edge = '#847cb0'
const cream = '#fff3d4', gold = '#ffce76', mint = '#78efd0'
const font = '"PingFang SC", "Microsoft YaHei", sans-serif'
const floor = id => Math.ceil(id / 3)
const address = id => String(floor(id) * 100 + (id - 1) % 3 + 1)

function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
}

function label(ctx, text, x, y, size, color, align = 'left', max = width, system = false) {
  ctx.fillStyle = color
  ctx.font = size + 'px ' + (system ? font : 'Pixel, ' + font)
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y, max)
}

function star(ctx, x, y, color) {
  rect(ctx, x - 5, y - 1, 11, 3, color)
  rect(ctx, x - 1, y - 5, 3, 11, color)
  rect(ctx, x, y, 1, 1, cream)
}

function masthead(ctx, subtitle) {
  const x = width / 2
  for (const dir of [-1, 1]) {
    rect(ctx, x + (dir < 0 ? -144 : 96), 33, 48, 1, edge)
    star(ctx, x + 85 * dir, 33, gold)
  }
  label(ctx, subtitle, x, 34, 14, gold, 'center')
  const title = '凌晨两点，还有谁没睡？'
  label(ctx, title, x, 79, 32, '#774467', 'center')
  label(ctx, title, x, 75, 32, cream, 'center')
}

function windowFrame(ctx, room, x, y, scale) {
  const w = 160 * scale, h = 104 * scale
  rect(ctx, x - 4, y - 4, w + 8, h + 9, ink)
  rect(ctx, x - 2, y - 2, w + 4, h + 4, '#524a7b')
  rect(ctx, x - 4, y + h + 2, w + 8, 2, edge)
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  if (room) drawRoom(ctx, room, 0)
  else {
    rect(ctx, 0, 0, 160, 104, '#1b1c43')
    for (let i = 0; i < 104; i += 8) rect(ctx, 0, i, 160, 6, '#2b2b57')
    rect(ctx, 70, 91, 20, 3, '#686495')
  }
  ctx.restore()
}

function facade(ctx, height) {
  rect(ctx, 6, 4, 524, height, ink)
  rect(ctx, 8, 0, 520, height, wall)
  for (const x of [8, 524]) {
    rect(ctx, x, 0, 4, height, '#564e80')
    rect(ctx, x, 0, 1, height, edge)
  }
  rect(ctx, 0, height, 536, 9, ink)
  rect(ctx, 2, height + 1, 532, 3, edge)
  rect(ctx, 2, height + 4, 532, 2, '#514d78')
}

function plate(ctx, room, x, y) {
  rect(ctx, x - 2, y, 164, 21, '#242344')
  if (!room) {
    label(ctx, '窗帘已拉上', x + 80, y + 11, 12, '#beb6ec', 'center')
    return
  }
  const no = address(room.id)
  const size = Math.max(27, no.length * 7 + 6)
  rect(ctx, x + 2, y + 3, size, 15, room.lit ? gold : '#8884b1')
  label(ctx, no, x + 2 + size / 2, y + 11, 12, ink, 'center')
  const end = room.demo ? 128 : 155
  label(ctx, room.name, x + size + 7, y + 11, 12, cream, 'left', end - size - 7, true)
  if (room.demo) label(ctx, '示例', x + 156, y + 11, 10, '#bdb7e7', 'right')
}

function panorama(ctx, rooms, topFloor, bottomFloor) {
  const byId = new Map(rooms.map(room => [room.id, room]))
  const stride = 148
  facade(ctx, (topFloor - bottomFloor + 1) * stride)
  for (let f = topFloor; f >= bottomFloor; f--) {
    const y = (topFloor - f) * stride
    if (f < topFloor) {
      rect(ctx, 4, y - 3, 528, 5, ink)
      rect(ctx, 5, y - 3, 526, 2, '#625b90')
    }
    for (let col = 0; col < 3; col++) {
      const x = 16 + 172 * col
      const room = byId.get((f - 1) * 3 + col + 1)
      windowFrame(ctx, room, x, y + 9, 1)
      plate(ctx, room, x, y + 120)
    }
  }
}

function messageLines(ctx, message) {
  // Wrap at grapheme boundaries, keeping joined emoji and Chinese punctuation together.
  const units = Intl.Segmenter
    ? Array.from(new Intl.Segmenter('zh', { granularity: 'grapheme' }).segment(message), s => s.segment)
    : [...message]
  const lines = []
  let line = ''
  ctx.font = '20px ' + font
  for (const c of units) {
    const limit = /^[。，、！？：；”」』）…]/u.test(c) ? 454 : 434
    if (line && ctx.measureText(line + c).width > limit) {
      lines.push(line)
      line = ''
    }
    line += c
  }
  if (line) lines.push(line)
  return lines
}

function letter(ctx, room) {
  facade(ctx, 538)
  windowFrame(ctx, room, 28, 14, 3)
  // A two-colour airmail edge and a warm, unprinted paper margin.
  rect(ctx, 24, 342, 488, 184, ink)
  rect(ctx, 26, 344, 484, 178, '#ffecca')
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < 6; j++) {
      for (const y of [344, 516]) {
        rect(ctx, 32 + i * 20 + 5 - j, y + j, 10, 1, i % 2 ? '#536b9d' : '#d56864')
      }
    }
  }
  const no = address(room.id)
  const size = Math.max(58, no.length * 13 + 16)
  rect(ctx, 48, 370, size, 32, ink)
  label(ctx, no, 48 + size / 2, 387, 22, gold, 'center')
  label(ctx, room.name, 60 + size, 387, 24, ink, 'left', 312 - size)
  const status = (room.demo ? '示例 · ' : '') + (room.lit ? '亮灯中' : '已熄灯')
  label(ctx, status, 486, 387, 16, room.lit ? '#17675d' : '#655473', 'right')
  for (let x = 48; x < 486; x += 8) rect(ctx, x, 416, 4, 1, '#cf9d84')
  const lines = messageLines(ctx, room.message || '今晚没有写下心情。')
  const leading = Math.min(27, 84 / lines.length)
  lines.forEach((s, i) => label(ctx, s, 48, 465 + (i - (lines.length - 1) / 2) * leading,
    Math.min(20, leading - 3), room.message ? '#392745' : '#776373', 'left', 438, true))
}

/** Render a live view or a stored scene. Only public room fields appear in exports. */
export async function postcard({ rooms, online, capturedAt = Date.now(), date, weather }, focusId = null, page = 0) {
  // Legacy snapshots have no weather field. Do not infer one from today's sky.
  const knownWeather = Object.hasOwn(weatherNames, weather)
  if (knownWeather) rooms = rooms.map(room => ({ ...room, weather }))
  const focus = focusId == null ? null : rooms.find(r => r.id === Number(focusId))
  if (focusId != null && !focus) throw new Error('找不到这间房')
  if (!rooms.length) throw new Error('还没有可合影的房间')
  const floors = rooms.reduce((n, r) => Math.max(n, floor(r.id)), 0)
  const pages = Math.ceil(floors / 20)
  if (!focus && (!Number.isInteger(page) || page < 0 || page >= pages)) throw new Error('合影页码无效')
  const bottom = (pages - page - 1) * 20 + 1
  const top = Math.min(bottom + 19, floors)
  const body = focus ? 538 : (top - bottom + 1) * 148
  const height = 180 + body + 84
  const canvas = document.createElement('canvas')
  canvas.width = width * 2
  canvas.height = height * 2
  const ctx = canvas.getContext('2d')
  ctx.scale(2, 2)
  ctx.imageSmoothingEnabled = false
  await document.fonts.load('16px Pixel', '夜猫公寓').catch(() => {})

  // Keep the moon above the parapet, even on a twenty-storey panorama.
  const offset = Math.max(0, Math.round((height * .17 - 102) / .83))
  ctx.save()
  ctx.translate(0, -offset)
  drawSky(ctx, width, height + offset)
  ctx.restore()
  if (knownWeather) drawWeather(ctx, width, height, weather, 0)
  masthead(ctx, '夜猫公寓 · ' + (focus ? '明信片' : date ? '两点留影' : '全楼合影'))
  const time = new Date(capturedAt + 8 * 60 * 60 * 1000).toISOString()
  const skyLabel = knownWeather ? '  ·  ' + weatherNames[weather] : ''
  const stamp = (date || time.slice(0, 10)).replaceAll('-', '.') + '  ' + time.slice(11, 16) + '  北京时间' + skyLabel
  label(ctx, stamp, width / 2, 116, 14, '#d3d0ff', 'center')
  ctx.save()
  ctx.translate(left, 135)
  drawRoof(ctx)
  ctx.translate(0, 45)
  if (focus) letter(ctx, focus)
  else panorama(ctx, rooms, top, bottom)
  ctx.restore()

  const demos = rooms.filter(r => r.demo).length
  const stats = '全楼在线 ' + online + ' 人  ·  另有 ' + demos + ' 间示例房'
  const split = pages > 1 && !focus
  const shade = ctx.createLinearGradient(0, height - 75, 0, height)
  shade.addColorStop(0, '#0c102900')
  shade.addColorStop(1, '#0c1029df')
  rect(ctx, 0, height - 75, width, 75, shade)
  label(ctx, stats, width / 2, height - (split ? 48 : 38), 16, mint, 'center')
  if (split) {
    const span = top === bottom ? top : bottom + '–' + top
    label(ctx, '第 ' + span + ' 层    ·    ' + (page + 1) + ' / ' + pages,
      width / 2, height - 22, 14, cream, 'center')
  }
  return canvas
}
