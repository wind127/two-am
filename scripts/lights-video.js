// Run from the repository root. No database, network requests or user media.
// --poster writes only the 3:4 example. --proof adds stills and a PCM score.
// The full 9:16 export requires FFmpeg with libx264 and AAC.
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas'
import { mkdirSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { drawObservation, drawLightScene } from '../public/observation-art.js'

const fps = 24
const duration = 16
const rate = 44100
const lamp = '#ffcd78'
const mint = '#93efd7'
const cream = '#fff1d3'
const ink = '#11132f'
const sky = '#0c112d'

// Original eight-bar miniature. Each melody note has a soft tine attack,
// a warm two-oscillator body and a short, alternating stereo echo.
function soundtrack() {
  const n = duration * rate
  const left = new Float64Array(n)
  const right = new Float64Array(n)
  function play(start, note, gain, pan, decay = 0.8, pad = false) {
    const first = Math.round(start * rate)
    const omega = 2 * Math.PI * 440 * 2 ** ((note - 69) / 12)
    const tail = Math.min(n - first, Math.ceil(decay * 8 * rate))
    for (let i = 0; i < tail; i++) {
      const t = i / rate
      const a = omega * t
      const volume = gain * (1 - Math.exp(-t / (pad ? 0.16 : 0.006))) * Math.exp(-t / decay)
      const tone = pad
        ? 0.5 * (Math.sin(a) + Math.sin(a * 1.003)) + 0.12 * Math.sin(2 * a)
        : Math.sin(a) + 0.35 * Math.sin(2.001 * a) + 0.21 * Math.sin(4.07 * a) * Math.exp(-t * 9)
      const sample = volume * tone
      left[first + i] += sample * (1 - pan)
      right[first + i] += sample * (1 + pan)
    }
  }
  const chords = [
    [38, 54, 57, 61, 64], [33, 52, 57, 59, 61], [35, 54, 57, 62, 66], [31, 50, 54, 57, 59],
    [38, 54, 57, 61, 64], [40, 55, 59, 62, 66], [33, 52, 57, 59, 61], [38, 54, 57, 61, 64],
  ]
  const melody = [
    [69, 73, 76], [71, null, 69], [66, 69, 74, 76], [78, null, 74],
    [81, 76, 73, 69], [71, 74, 78, 79], [76, null, 73], [74],
  ]
  chords.forEach(([bass, ...notes], bar) => {
    const t = bar * 2
    play(t, bass, 0.12, 0, 1.25, true)
    notes.forEach((note, k) => {
      play(t + k * 0.06, note, 0.046, k % 2 ? -0.26 : 0.26, 1.05, true)
      play(t + k * 0.49, note, 0.026, 0.2 - 0.13 * k, 0.37)
    })
    melody[bar].forEach((note, k) => {
      if (note) play(t + k * 0.5, note, k ? 0.083 : 0.119, bar % 2 ? 0.11 : -0.11)
    })
  })
  for (const when of [3.56, 7.52, 11.56]) {
    play(when, 81, 0.045, -0.35, 0.35)
    play(when + 0.12, 88, 0.045, 0.35, 0.38)
  }
  const echo = Math.round(rate * 0.375)
  let peak = 0
  for (let i = 0; i < n; i++) {
    if (i >= echo) {
      left[i] += 0.18 * right[i - echo]
      right[i] += 0.18 * left[i - echo]
    }
    const fade = Math.min(1, (n - i) / rate, i / (rate * 0.18))
    left[i] *= fade
    right[i] *= fade
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
  }
  const wav = Buffer.alloc(44 + n * 4)
  wav.write('RIFF')
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(2, 22)
  wav.writeUInt32LE(rate, 24)
  wav.writeUInt32LE(4 * rate, 28)
  wav.writeUInt16LE(4, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(n * 4, 40)
  for (let i = 0; i < n; i++) {
    wav.writeInt16LE(Math.round((left[i] * 27500) / peak), 44 + i * 4)
    wav.writeInt16LE(Math.round((right[i] * 27500) / peak), 46 + i * 4)
  }
  return wav
}

GlobalFonts.registerFromPath('public/fusion.woff2', 'Pixel')
const example = drawObservation(createCanvas(1, 1), {
  date: '2026-12-12',
  online: 251,
  counts: [42, 19, 63, 34, 21, 15],
  demo: true,
})
writeFileSync('docs/observation.png', example.toBuffer('image/png'))
if (process.argv.includes('--poster')) process.exit(0)

mkdirSync('.tmp', { recursive: true })
const score = '.tmp/rooftop-music.wav'
writeFileSync(score, soundtrack())
const canvas = createCanvas(720, 1280)
const ctx = canvas.getContext('2d')
ctx.scale(2, 2)
ctx.imageSmoothingEnabled = false
const cat = await loadImage('public/cat.svg')
function block(x, y, w, h, color) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
}
function words(str, y, size, color = cream, x = 180, width = 318) {
  ctx.font = size + 'px Pixel'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = color
  ctx.fillText(str, x, y, width)
}
function spark(x, y, r, color) {
  x = Math.round(x)
  y = Math.round(y)
  block(x - r, y - 1, r * 2 + 1, 3, color)
  block(x - 1, y - r, 3, r * 2 + 1, color)
  block(x - 2, y - 2, 5, 5, cream)
}
function fade(value) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

function reel(frame) {
  const time = frame / fps
  const section = Math.floor(time / 4)
  const t = time % 4
  const horizon = 148 + Math.round(6 * Math.cos(time * 0.41))
  block(0, 0, 360, 640, ink)
  block(0, 0, 360, horizon, sky)
  ctx.save()
  ctx.translate(0, horizon)
  const lights = 3 * fade(time - 1) + 24 * fade((time - 3) / 4) + 612 * fade((time - 7) / 6)
  drawLightScene(ctx, { lights: Math.floor(lights), seconds: time })
  ctx.restore()
  for (let i = 0; i < 84; i++) {
    const x = (i * i * 3 + i * 7) % 360
    const y = (i * 37) % 144
    ctx.globalAlpha = 0.26 + 0.18 * Math.sin(i * 4 + time * 2.4)
    block(x, y, 1, 1, '#d8dcff')
  }
  ctx.globalAlpha = 1
  ctx.drawImage(cat, 123, 53, 18, 18)
  words('夜 猫 公 寓', 63, 15, mint, 193)
  words('示例故事  ·  模拟数据', 567, 14, '#bcb7e2')

  // The star leaves the lantern, then arrives at a different window.
  if (time >= 5.5 && time <= 8.5) {
    const flight = (t) => ({
      x: 288 - 208 * t,
      y: horizon + 247 - 80 * t - 77 * Math.sin(Math.PI * t),
    })
    const u = fade((time - 5.5) / 2.4)
    for (let i = 20; i > 0; i--) {
      const { x, y } = flight(Math.max(0, u - i * 0.009))
      ctx.globalAlpha = (1 - i / 20) * fade((8.25 - time) * 3)
      block(Math.round(x), Math.round(y), 2, 2, lamp)
    }
    const { x, y } = flight(u)
    ctx.globalAlpha = Math.min(fade((time - 5.5) * 3), fade((8.5 - time) * 2))
    spark(x, y, 6 + Math.round(2 * Math.sin(time * 6)), lamp)
    ctx.globalAlpha = 1
  }
  const lines = [
    ['凌晨两点，', '还有谁没睡？'],
    ['我在屋顶', '留了一盏灯。'],
    ['我睡着以后，', '有人接住了它。'],
    ['今夜，', '换你来留灯吗？'],
  ]
  const appear = fade(t * 3)
  const disappear = fade((4 - t) * 4)
  ctx.save()
  ctx.globalAlpha = Math.min(disappear, section ? appear : 1)
  ctx.translate(0, Math.round((1 - appear) * 8))
  words(lines[section][0], 119, 28)
  words(lines[section][1], 163, 34, '#853f61')
  words(lines[section][1], 160, 34, lamp)
  ctx.restore()

  ctx.save()
  const lower = fade((t - 0.27) * 2.6)
  ctx.globalAlpha = Math.min(disappear, lower)
  ctx.translate(0, Math.round((1 - lower) * 17))
  if (section === 0) {
    words('02:00', 479, 38, mint)
    words('窗外的末班车开走了。', 521, 17, cream)
  } else if (section === 1 || section === 2) {
    block(37, 454, 286, 83, '#77435c')
    block(37, 451, 286, 81, cream)
    block(149, 446, 62, 11, '#efb16f')
    words(section === 1 ? '给下一位路过的你' : '昨 夜 回 音', 475, 14, '#864455')
    words(section === 1 ? '替我看看今晚的月亮吧。' : '有人对你的灯说了谢谢。', 506, 20, ink)
    if (section === 2) {
      spark(66, 474, 5, '#df7b63')
      spark(294, 474, 5, '#df7b63')
    }
  } else {
    words('写一句话，', 472, 22, mint)
    words('给下一位还醒着的人。', 510, 22, cream)
  }
  ctx.restore()
}

if (process.argv.includes('--proof')) {
  for (const t of [1, 5, 7, 10, 14]) {
    reel(t * fps)
    writeFileSync('.tmp/lights-' + t + '.png', canvas.toBuffer('image/png'))
  }
} else {
  const child = spawn(
    process.env.FFMPEG || 'ffmpeg',
    [
      '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '720x1280',
      '-framerate', String(fps), '-i', 'pipe:0', '-i', score,
      '-vf', 'scale=1080:1920:flags=neighbor,format=yuv420p',
      '-c:v', 'libx264', '-threads', '3', '-preset', 'veryfast', '-crf', '17',
      '-c:a', 'aac', '-ar', String(rate), '-b:a', '160k', '-t', String(duration),
      '-movflags', '+faststart', 'docs/lights.mp4',
    ],
    { stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true }
  )
  const finished = once(child, 'close')
  await once(child, 'spawn')
  for (let n = 0; n < duration * fps; n++) {
    reel(n)
    const pixels = Buffer.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data)
    if (!child.stdin.write(pixels)) await once(child.stdin, 'drain')
  }
  child.stdin.end()
  const [code] = await finished
  if (code !== 0) throw new Error('FFmpeg exit ' + code)
}
