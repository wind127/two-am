// One transparent layer, painted after the skyline but before the apartment.
// The caller clears it and advances frame at 12 fps. Frame 0 is also composed
// for reduced-motion mode and for a still photograph.
import { t } from './i18n.js'

export const weatherNames = Object.freeze({
  get clear() { return t('晴夜', 'Clear') },
  get rain() { return t('细雨', 'Drizzle') },
  get snow() { return t('落雪', 'Snow') },
  get storm() { return t('雷雨', 'Storm') },
  get meteor() { return t('流星雨', 'Meteors') },
})

const washes = {
  rain: ['#10274744', '#20496e50', '#18234b24'],
  snow: ['#36649630', '#86bcd84f', '#638fc838'],
  storm: ['#20173966', '#28205675', '#18144460'],
  meteor: ['#250c532b', '#6e33802d', '#15133812'],
}
const { min, max, round, floor, sin, cos, PI } = Math
const wrap = (n, length) => ((n % length) + length) % length

export function drawWeather(ctx, w, h, weather, frame = 0) {
  if (w < 1 || h < 1 || !Object.hasOwn(washes, weather)) return
  ctx.save()
  // Repeatable positions without retaining a particle system between frames.
  let seed = 33185
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const skyH = min(h, 545)
  const scale = min(1.45, max(0.55, w / 620))
  const small = w <= 350
  let lastColor
  function dot(x, y, color, width = 1, height = 1) {
    x = round(x)
    y = round(y)
    const x2 = min(w, x + width),
      y2 = min(h, y + height)
    x = max(0, x)
    y = max(0, y)
    if (x2 <= x || y2 <= y) return
    if (lastColor !== color) lastColor = ctx.fillStyle = color
    ctx.fillRect(x, y, x2 - x, y2 - y)
  }
  function glow(x, y, radius, color) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
    light.addColorStop(0, color + '64')
    light.addColorStop(0.4, color + '2b')
    light.addColorStop(1, color + '00')
    const d = Math.ceil(radius)
    dot(x - d, y - d, light, d * 2, d * 2)
  }
  const [top, middle, base] = washes[weather]
  const wash = ctx.createLinearGradient(0, 0, 0, h)
  wash.addColorStop(0, top)
  wash.addColorStop(0.68, middle)
  wash.addColorStop(1, base)
  dot(0, 0, wash, w, h)

  // Keep bright foreground strokes away from the title, even on narrow phones.
  const overType = (x, y) =>
    y < (small ? 74 : 129) && (y < 29 || (x > w * (small ? 0.09 : 0.21) && x < w * (small ? 0.91 : 0.79)))

  function shower(storm) {
    const count = min(1400, Math.ceil((w * h) / ((storm ? 530 : 970) * min(1, scale))))
    const slope = storm ? 0.45 : 0.245
    const tones = ['#a4cbff3c', '#afd6f555', '#d2ebff70']
    for (let i = 0; i < count; i++) {
      const layer = i % 3
      const speed = (storm ? 6 : 4) + layer * 1.65 + random()
      const len = round((3 + layer * 2 + random() * 3 + (storm ? 3 : 0)) * scale)
      const y = wrap(random() * (h + len) + frame * speed, h + len)
      const x = wrap(random() * w - slope * speed * frame, w)
      const faded = overType(x, y)
      if (faded && layer !== 0) continue
      // This is a pixel line. Each vertical run takes one fill.
      for (let start = 0; start < len;) {
        const dx = floor(start * slope)
        const next = min(len, Math.ceil((dx + 1) / slope))
        dot(x + dx, y - next, faded ? '#a4cbff20' : tones[layer], 1, next - start)
        start = next
      }
    }
  }

  function snow() {
    const tones = ['#e1efff60', '#c1ddff94', '#fff9efa8', '#f0f3ffe0']
    const count = min(1200, Math.ceil((w * h) / (810 * min(1, scale))))
    for (let i = 0; i < count; i++) {
      const layer = i % 4
      const speed = 0.57 + layer * 0.49 + random() * 0.15
      const seedX = w * random(),
        seedY = h * random()
      const y = wrap(seedY + frame * speed, h)
      const x = wrap(seedX + sin(frame * 0.04 + seedY) * 7 - frame * speed * 0.38, w)
      const far = overType(x, y)
      const color = tones[far ? 0 : layer]
      if (far && layer > 1) continue
      if (layer === 3 && !far && i % 16 === 3) {
        dot(x - 1, y, color, 3)
        dot(x, y - 1, color, 1, 3)
        dot(x - 2, y - 2, '#b4ceff28', 5, 5)
      } else {
        const size = layer === 3 && !small ? 2 : 1
        dot(x, y, color, size, size)
      }
    }
  }

  function thunder() {
    // A slow, localised glow inside the cloud, never a full-screen flash.
    const pulse = (0.5 + 0.5 * cos((frame * PI) / 60)) ** 4
    const x = w * 0.078,
      y = small ? min(74, h * 0.22) : skyH * 0.29
    const unit = small ? 0.43 : scale
    glow(x, y, unit * 49, '#a281ff')
    for (const [left, level, width, height] of [
      [-82, -11, 104, 8],
      [-71, -18, 69, 9],
      [-52, -23, 33, 9],
      [-51, -5, 88, 5],
      [-19, -14, 29, 6],
      [0, -8, 29, 5],
      [31, -4, 14, 3],
      [2, 2, 27, 1],
      [-77, 3, 58, 1],
    ]) {
      dot(
        x + unit * left,
        y + unit * level,
        level > 0 ? '#a795e147' : '#22204a86',
        round(width * unit),
        round(height * unit)
      )
    }
    const chain = (points) => {
      for (let i = 1; i < points.length; i++) {
        const [x0, y0] = points[i - 1],
          [x1, y1] = points[i]
        const steps = Math.ceil(max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * unit)
        for (let n = 0; n < steps; n++) {
          const px = x + (x0 + ((x1 - x0) * n) / steps) * unit
          const py = y + (y0 + ((y1 - y0) * n) / steps) * unit
          dot(px - 1, py, '#ac81ff55', 3)
          dot(px, py, '#dcdeff')
        }
      }
    }
    const opacity = ctx.globalAlpha
    ctx.globalAlpha = opacity * (0.23 + 0.75 * pulse)
    chain([
      [0, 0],
      [4, 7],
      [-4, 15],
      [-2, 20],
      [-12, 27],
      [-7, 26],
      [-13, 34],
      [-12, 38],
      [-22, 51],
    ])
    ctx.globalAlpha *= 0.64
    chain([
      [-2, 20],
      [7, 27],
      [6, 30],
      [13, 35],
      [14, 40],
    ])
    ctx.globalAlpha = opacity
  }

  function shootingStars() {
    // Meteors fly in parallel from a radiant beyond the right edge. The
    // stagger puts several on the still image without filling the headline.
    const alpha = ctx.globalAlpha
    const tracks = [
      [0.065, 0.26, 0, 1.05, '#9acaff'],
      [0.144, 0.23, 47, 0.73, '#ffca9d'],
      [0.922, 0.33, 8, 1, '#f5b8ec'],
      [0.787, 0.15, 31, 0.83, '#ffc9af'],
      [0.13, 0.416, 11, 0.7, '#98eaff'],
      [0.931, 0.49, 55, 0.52, '#9acaff'],
      [0.034, 0.17, 26, 0.46, '#f7b6ff'],
      [0.667, 0.078, 53, 0.82, '#ffca9d'],
    ]
    for (const [u, v, delay, mult, tint] of tracks) {
      const progress = wrap(frame + delay + 12, 68) / 34
      if (progress >= 1) continue
      const opacity = sin(PI * progress)
      const len = round(65 * scale * mult)
      // Offset the eastern tracks from the crescent on narrow phones.
      const origin = small && u > 0.75 ? u - 0.15 : u
      const x = round(w * origin - (progress - 0.44) * len * 1.9)
      const mobileY = 71 + v * 35
      const y = round((small ? min(mobileY, h * 0.5) : skyH * v) + (progress - 0.44) * len * 0.9)
      // The top of a vertical screen has very little free space. Keep
      // two small meteors above the parapet at the screen edges.
      const pale = overType(x, y)
      ctx.globalAlpha = alpha * opacity * (pale ? 0.28 : 1)
      for (let i = 0; i < len; i++) {
        const py = y - round(i * 0.47)
        ctx.globalAlpha = alpha * opacity * (overType(x + i, py) ? 0.18 : 1) * (1 - i / len) ** 1.6
        dot(x + i, py, tint)
        if (mult > 0.8) dot(x + i, py + 1, tint + '40')
        if ((i + delay) % 8 === 3) dot(x + i, py + (i % 3 ? 3 : -2), tint)
      }
      ctx.globalAlpha = alpha * opacity * (pale ? 0.32 : 1)
      glow(x, y, len * 0.21, tint)
      if (len > 29) {
        dot(x - 2, y, tint, 5)
        dot(x, y - 2, tint, 1, 5)
      }
      dot(x, y, '#fffadc')
    }
    ctx.globalAlpha = alpha
  }

  if (weather === 'snow') snow()
  else if (weather === 'meteor') shootingStars()
  else {
    if (weather === 'storm') thunder()
    shower(weather === 'storm')
  }
  ctx.restore()
}
