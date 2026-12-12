// Short portrait reel for the repository. Only fictional apartments appear.
// Requires an FFmpeg executable with libx264 and AAC. Run from project root.
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas'
import { drawDistrict, drawEnvelope } from '../public/diary-art.js'
import { mkdirSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { drawRoom } from '../public/room-art.js'
import { drawRoof } from '../public/roof.js'
import { drawSky } from '../public/sky.js'
import { seeds } from '../public/seeds.js'
import { renderLoop } from '../public/music.js'
import { drawWeather } from '../public/weather.js'
import { drawHarbour } from '../public/sea-art.js'

mkdirSync('.tmp', { recursive: true })
GlobalFonts.registerFromPath('public/fusion.woff2', 'Pixel')
const w = 540,
  h = 960,
  fps = 12,
  duration = 16
const frame = createCanvas(w, h),
  ctx = frame.getContext('2d')
ctx.imageSmoothingEnabled = false
const sky = createCanvas(w, h)
drawSky(sky.getContext('2d'), w, h, 0, { x: 448, y: 140, radius: 27 })
const roof = createCanvas(536, 45)
drawRoof(roof.getContext('2d'))
const ink = '#11132e',
  milk = '#fff2d0',
  gold = '#ffcb7d',
  mint = '#8ceccf'
const cache = new Map()
function room(id, step, lit = seeds[id - 1].lit) {
  const key = [id, step, lit].join('-')
  if (!cache.has(key)) {
    const tile = createCanvas(160, 104)
    drawRoom(tile.getContext('2d'), { ...seeds[id - 1], lit }, step)
    cache.set(key, tile)
  }
  return cache.get(key)
}
function box(x, y, width, height, c) {
  ctx.fillStyle = c
  ctx.fillRect(x, y, width, height)
}
function text(value, y, size = 24, color = milk, shadow = ink) {
  ctx.font = size + 'px Pixel'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  if (shadow) {
    ctx.fillStyle = shadow
    ctx.fillText(value, w / 2, y + Math.ceil(size / 13))
  }
  ctx.fillStyle = color
  ctx.fillText(value, w / 2, y)
}
function star(x, y) {
  box(x - 7, y - 1, 15, 3, gold)
  box(x - 1, y - 7, 3, 15, gold)
  box(x - 3, y - 3, 7, 7, milk)
}
function building(y, tick, lights = true) {
  ctx.drawImage(roof, 2, y)
  box(8, y + 44, 524, h, ink)
  box(12, y + 44, 516, h, '#383866')
  for (let row = 0; row < 5; row++) {
    const base = y + 50 + row * 137
    for (let col = 0; col < 3; col++) {
      const x = 18 + col * 172,
        id = 16 - row * 3 + col,
        who = seeds[id - 1]
      const lit = who.lit && (lights || row > 1)
      box(x - 4, base - 3, 168, 133, ink)
      ctx.drawImage(room(id, (tick + id * 3) % 12, lit), x, base)
      box(x, base + 104, 160, 23, '#222145')
      box(x + 7, base + 113, 6, 6, lit ? mint : '#7f7d9c')
      ctx.save()
      ctx.translate(x + 80 - w / 2, 0)
      text(who.name, base + 116, 16, lit ? milk : '#c0bada')
      ctx.restore()
    }
    box(7, base + 130, 526, 2, '#736da3')
  }
}
function detail(tile, offset = 0) {
  ctx.save()
  ctx.translate(offset, 0)
  box(20, 309, 500, 334, ink)
  box(23, 312, 494, 328, '#7d72aa')
  box(26, 315, 488, 322, ink)
  ctx.drawImage(tile, 30, 320, 480, 312)
  ctx.restore()
}
const bottle = process.argv.includes('--bottle')
const diary = process.argv.includes('--diary')
const district = createCanvas(264, 116),
  envelope = createCanvas(264, 88)
const keepsake = diary ? await loadImage('docs/night-card.png') : null
const harbour = createCanvas(240, 94)
const rewardRoom = createCanvas(160, 104)
function message(y, label, line) {
  box(39, y + 5, 462, 112, ink)
  box(39, y, 462, 112, milk)
  box(230, y - 6, 80, 13, '#efb26c')
  text(label, y + 31, 19, '#805057', null)
  text(line, y + 73, 29, ink, null)
}
function letterStory(i, t, tick) {
  drawWeather(ctx, w, h, t < 3.5 ? 'rain' : 'meteor', i)
  if (t < 3.5) {
    text('凌晨两点，', 196, 52)
    text('还有谁没睡？', 271, 60, milk, '#a15e71')
    building(352 - Math.round(t * 18), tick)
  } else if (t < 9) {
    const sent = t >= 6
    text(sent ? '有人捞到了。' : '寄出一只漂流瓶', 216, 46)
    text(sent ? '收到一封回信' : '给还醒着的陌生人', 275, 24, gold)
    drawHarbour(harbour, sent)
    box(24, 333, 492, 200, ink)
    ctx.drawImage(harbour, 30, 339, 480, 188)
    message(556, '我  ·  02:00', '刚才的流星，分你一半。')
    if (sent) {
      const y = 697 + Math.round(42 * Math.max(0, 1 - 3 * (t - 6)))
      message(y, '匿名来信  ·  02:03', '那我把愿望也分给你。')
      if (t > 6.5) {
        star(108, 253)
        star(432, 253)
      }
    }
  } else if (t < 12.5) {
    text('第二晚，', 185, 46)
    text('窗边多了一只兔子', 256, 40, gold)
    drawRoom(rewardRoom.getContext('2d'), { ...seeds[15], lit: true, decor: 4, weather: 'meteor' }, tick)
    detail(rewardRoom)
    text('窗台收藏  ·  月兔灯', 702, 27)
  } else {
    text('今夜，', 194, 48)
    text('你想写给谁？', 267, 53, gold, '#884961')
    building(372 + Math.round((t - 12.5) * 5), tick, t > 12.9)
  }
}
function nightDiary(i, t, tick) {
  drawWeather(ctx, w, h, t < 3 ? 'rain' : 'meteor', i)
  if (t < 3) {
    text('凌晨两点，', 192, 51)
    text('你在想谁？', 263, 60, gold, '#924e68')
    building(355 - Math.round(16 * t), tick)
  } else if (t < 7.5) {
    text('有人也在想念。', 215, 45)
    text('深夜情绪地图', 282, 25, mint)
    const levels = [12, 5, 8, 4, 9, 2].map((target, n) =>
      Math.min(target, Math.max(0, Math.floor((t - 3) * 4) - n))
    )
    drawDistrict(district, levels, 0)
    box(0, 354, 540, 244, ink)
    ctx.drawImage(district, 6, 360, 528, 232)
    box(0, 598, w, 108, '#141333ed')
    for (const [n, label] of ['想念', '赶工', '晚睡', '放空', '期待', '休息'].entries()) {
      ctx.save()
      ctx.translate(50 + n * 88 - 270, 0)
      text(label, 632, 23, n ? milk : '#ffabbd')
      text(String(levels[n]), 677, 29, n ? milk : '#ffabbd')
      ctx.restore()
    }
  } else if (t < 12) {
    const open = t >= 10
    text(open ? '七天后，拆开它。' : '写给未来的我', 214, 44)
    text(open ? '收到一封过去的信' : '约好七天后再见', 276, 24, gold)
    drawEnvelope(envelope, open)
    box(0, 355, 540, 188, ink)
    ctx.drawImage(envelope, 6, 361, 528, 176)
    message(
      608,
      open ? '来 信  ·  02:00' : '寄 出  ·  02:00',
      open ? '你有好好照顾自己吗？' : '收件人  ·  七天后的我'
    )
  } else {
    const y = Math.round(156 + 36 * Math.max(0, 1 - 2 * (t - 12)))
    box(44, y - 6, 452, 600, ink)
    ctx.drawImage(keepsake, 50, y, 440, 588)
    text('你是哪一种夜猫？', 810, 37, gold)
  }
}
function render(i) {
  const t = i / fps,
    tick = Math.floor(i / 3) % 12
  ctx.drawImage(sky, 0, 0)
  text('夜 猫 公 寓', 89, 23, '#c5c6ff')
  star(170, 89)
  star(370, 89)
  if (diary) nightDiary(i, t, tick)
  else if (bottle) letterStory(i, t, tick)
  else if (t < 4) {
    text('凌晨两点，', 196, 52)
    text('还有谁没睡？', 271, 60, milk, '#a15e71')
    building(352 - Math.round(t * 18), tick)
  } else if (t < 8) {
    const elapsed = t - 4
    const id = elapsed < 1.5 ? 16 : elapsed < 2.65 ? 13 : 15
    text('点亮你的房间', 206, 47)
    text('701 室', 271, 24, gold)
    detail(room(id, tick, elapsed > 0.38))
    box(70, 680, 400, 58, '#141539ed')
    text(
      elapsed < 0.38
        ? '…'
        : id === 16
          ? '赶工  /  书架  /  小猫'
          : id === 13
            ? '画画  /  唱片  /  樱花粉'
            : '发呆  /  鱼缸  /  薄荷绿',
      709,
      26
    )
  } else if (t < 12) {
    const elapsed = t - 8
    const dx = elapsed < 0.75 ? Math.round(4 * Math.sin(24 * elapsed)) : 0
    text('敲敲隔壁的窗', 206, 47)
    text('602 室  ·  小卷', 271, 24, gold)
    detail(room(17, tick), dx)
    if (elapsed > 0.8) {
      const y = 670 + Math.round(28 * Math.max(0, 1.2 - elapsed))
      box(49, y + 6, 442, 106, ink)
      box(49, y, 442, 106, milk)
      box(240, y - 5, 60, 14, '#f6ad79')
      text('窗 边 便 签', y + 30, 18, '#805057', null)
      text('今晚有月亮，别忘了抬头。', y + 71, 30, ink, null)
    }
  } else {
    text('给还没睡的人', 194, 48)
    text('留一盏灯。', 267, 56, gold, '#884961')
    text('你想住在哪一间？', 350, 25)
    building(416 + Math.round((t - 12) * 5), tick, t > 12.5)
  }
  box(0, 880, w, 80, '#10122f')
  text('夜猫公寓  ·  示例画面', 908, 19, '#d2d0f9')
  if (t > 15.5) box(0, 0, w, h, 'rgba(9,10,31,' + (t - 15.5) * 1.9 + ')')
}

const cover = process.argv.includes('--proof')
if (cover) {
  for (const n of [1, 5, 7, 10, 14]) {
    render(n * fps)
    writeFileSync('.tmp/teaser-' + n + '.png', frame.toBuffer('image/png'))
  }
} else {
  writeFileSync('.tmp/train.wav', renderLoop(3))
  const proc = spawn(
    process.env.FFMPEG || 'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      '540x960',
      '-framerate',
      String(fps),
      '-i',
      'pipe:0',
      '-i',
      '.tmp/train.wav',
      '-vf',
      'scale=1080:1920:flags=neighbor,fps=24,format=yuv420p',
      '-c:v',
      'libx264',
      '-threads',
      '3',
      '-preset',
      'veryfast',
      '-crf',
      '17',
      '-c:a',
      'aac',
      '-af',
      'volume=14dB,afade=t=in:d=0.25,afade=t=out:st=14.9:d=1.1',
      '-ar',
      '44100',
      '-b:a',
      '128k',
      '-t',
      String(duration),
      '-movflags',
      '+faststart',
      diary ? 'docs/diary.mp4' : bottle ? 'docs/bottle.mp4' : 'docs/night.mp4',
    ],
    { stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true }
  )
  const done = once(proc, 'close')
  await once(proc, 'spawn')
  for (let i = 0; i < duration * fps; i++) {
    render(i)
    if (!proc.stdin.write(Buffer.from(ctx.getImageData(0, 0, w, h).data))) await once(proc.stdin, 'drain')
  }
  proc.stdin.end()
  const [code] = await done
  if (code !== 0) throw new Error('FFmpeg exit ' + code)
}
