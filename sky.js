// One logical pixel per brush stroke. The apartment and the sky are separate layers,
// so only a resize (or a new panorama) needs to redraw the city.
export function drawSky(ctx, w, h, frame = 0, moon = null) {
  if (w < 1 || h < 1) return
  ctx.save()
  const { floor, round, min, max } = Math
  const scale = max(.55, min(h / 490, w / 330, 2))
  const portrait = w < .88 * h
  let seed = 830647
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const int = n => floor(random() * n)
  const pick = colors => colors[int(colors.length)]

  let currentPaint
  function box(x, y, width, height, paint) {
    if (paint !== currentPaint) ctx.fillStyle = currentPaint = paint
    ctx.fillRect(round(x), round(y), max(1, round(x + width) - round(x)),
      max(1, round(y + height) - round(y)))
  }
  function line(x, y, endX, endY, paint) {
    const n = max(1, Math.ceil(max(Math.abs(endX - x), Math.abs(endY - y))))
    for (let i = 0; i <= n; i++) box(x + (endX - x) * i / n, y + (endY - y) * i / n, 1, 1, paint)
  }
  function glow(x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color + '60')
    g.addColorStop(.44, color + '23')
    g.addColorStop(1, color + '00')
    box(x - r, y - r, r * 2, r * 2, g)
  }
  function sparkle(x, y, size, color) {
    box(x - size, y, 2 * size + 1, 1, color + 'ad')
    box(x, y - size, 1, 2 * size + 1, color + 'ad')
    box(x, y, 1, 1, '#fffbe7')
  }

  const sky = ctx.createLinearGradient(0, 0, 0, h)
  const stops = [[0, '#0c1030'], [.15, '#161a46'], [.32, '#282d69'], [.46, '#4c4c94'],
    [.57, '#885da6'], [.66, '#d485a5'], [.7, '#faada7']]
  for (const [y, c] of stops) sky.addColorStop(y, c)
  box(0, 0, w, h, sky)

  const mx = moon?.x ?? round(w * (portrait ? .86 : .805))
  const my = moon?.y ?? round(h * .17)
  const r = moon?.radius ?? max(5, round(17 * scale))
  const inMoon = (x, y) => (x - mx) ** 2 + (y - my) ** 2 < (r + 5) ** 2
  const starColors = ['#818bcc60', '#d0caff77', '#b4c9ff90', '#ffe6bbba', '#bedbffbd']
  for (let i = 0; i < w * h / 1120; i++) {
    const x = int(w), y = int(h * .55)
    if (inMoon(x, y) || (x > w * .29 && x < w * .71 && random() < .65)) continue
    box(x, y, 1, 1, pick(starColors))
  }
  const stars = [[.042,.18], [.122,.085], [.187,.275], [.258,.144], [.078,.38],
    [.32,.072], [.667,.264], [.721,.091], [.755,.32], [.9,.238], [.947,.116], [.863,.417]]
  for (const [i, [u, v]] of stars.entries()) {
    const x = w * u, y = h * v
    if (inMoon(x, y) || (portrait && i % 2)) continue
    const color = i % 3 ? '#b2d9ff' : '#ffe2a6'
    glow(x, y, 4, color)
    sparkle(x, y, i % 3 === 1 && !portrait ? 2 : 1, color)
  }
  const trail = max(12, round(41 * scale))
  const sx = round(w * .149), sy = round(h * .205)
  for (let i = 0; i < trail; i++) {
    ctx.globalAlpha = .87 * (1 - i / trail) ** 1.7
    box(sx + i, sy - i * .45, 1, 1, '#8fc8ff')
  }
  ctx.globalAlpha = 1
  sparkle(sx, sy, 1, '#d7efff')
  glow(sx, sy, 5, '#69ceff')

  // Tilt the tips upward. An offset circle cuts through the disk to reveal the real sky.
  glow(mx - r * .4, my + r * .3, r * 3.6, '#ffb965')
  glow(mx - r * .53, my + r * .45, r * 1.6, '#ffe89a')
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      const d = x * x + y * y
      const hole = (x - .41 * r) ** 2 + (y + .33 * r) ** 2
      if (d >= r * r || hole < r * r * .88) continue
      const edge = d > (r - 1) ** 2 || hole < r * r
      box(mx + x, my + y, 1, 1, edge ? '#ffd77f' : y > r * .55 ? '#ffe59a' : '#fff5c0')
    }
  }

  // Wisps have a flat base and broken, peach-coloured lower edges at the horizon.
  function cloud(u, v, size, flip, tints) {
    const unit = size * scale
    const stroke = (x, y, len, ht, c) =>
      box(w * u + (flip ? -x - len : x) * unit, h * v + unit * y, len * unit, ht * unit, tints[c])
    const bank = [
      [0,-5,95,5], [7,-10,62,7], [17,-16,31,8], [22,-20,21,6], [28,-22,12,3],
      [44,-13,12,6], [54,-11,7,3], [58,-9,18,6], [72,-7,12,4], [86,-4,23,3],
      [3,-13,21,12], [4,-15,9,4], [66,-3,54,2], [115,-2,10,1]
    ]
    for (const [x, y, a, b] of bank) stroke(x, y, a, b, 0)
    for (const [x, y, a, b] of [[0,-4,69,4], [0,-8,34,6], [18,-6,32,3], [51,-2,37,2],
      [47,0,27,1], [78,-2,36,1], [107,-4,10,1], [132,-2,18,1]]) stroke(x, y, a, b, 1)
    for (const [x, y, a] of [[7,0,48], [35,1,25], [59,0,23], [86,-1,19], [73,4,22],
      [42,4,15], [120,0,9], [101,3,6]]) stroke(x, y, a, 1, 2)
  }
  cloud(-.018, .347, .97, false, ['#323675','#393c7f','#494588'])
  cloud(1.02, .315, .78, true, ['#30316f','#353774','#444282'])
  cloud(.784, .389, .45, false, ['#41458c','#494a92','#5b5296'])
  cloud(.099, .473, .65, false, ['#5a549d','#675a9f','#7863aa'])
  cloud(1.065, .526, 1.85, true, ['#5e549b','#6e5c9f','#9a6ca9'])
  cloud(-.072, .554, 2.18, false, ['#69569b','#795da2','#a473ac'])

  function beacon(x, y) {
    glow(x, y, 4, '#ff6186')
    box(x, y, 1, 1, '#ff887c')
  }

  function landmarks() {
    const tx = round(w * .083), ty = round(h * .408)
    const steel = '#36396f'
    const unit = h * .002
    line(tx, ty, tx, ty + 43 * unit, steel)
    for (let i = 2; i < 19; i += 6) box(tx, ty + i * unit, 1, 2 * unit, '#f5879d')
    beacon(tx, ty)
    for (let i = 0; i < 17; i++) {
      const y = ty + (19 + 9 * i) * unit
      const radius = scale * (1 + .078 * i * i)
      const next = scale * (1 + .078 * (i + 1) ** 2)
      for (const dir of [-1, 1]) {
        const x = tx + radius * dir
        line(x, y, tx + next * dir, y + 9 * unit, steel)
        if (i < 10) {
          line(x, y, tx - next * dir, y + 9 * unit, '#515189')
        } else {
          line(x, y, tx, y + 9 * unit, '#515189')
          line(tx, y, tx + next * dir, y + 9 * unit, '#515189')
          line(x - dir, y, tx + (next - 2) * dir, y + 9 * unit, steel)
        }
        box(x, y, 1, 1, '#dc81a0')
      }
      if (i === 2 || i === 5) {
        const half = (i === 2 ? 4 : 7) * scale
        box(tx - half, y - 2, half * 2 + 1, 5, steel)
        box(tx - half + 1, y - 1, half * 2 - 1, 1, '#ea91a7')
        box(tx - half - 1, y + 2, half * 2 + 3, 1, '#373a79')
      }
    }
    // The stepped office block on the opposite bank.
    const east = round(.899 * w), y = round(.491 * h)
    const col = (dx, dy, a, b, c) => box(east + dx * scale, y + dy * scale, a * scale, b * scale, c)
    col(-5, -14, 1, 13, '#46467d')
    col(4, -10, 1, 11, '#46467d')
    beacon(east - 5 * scale, y - 14 * scale)
    col(-8, -4, 15, 6, '#49467f')
    col(-11, 0, 24, h / scale, '#44437a')
    col(-11, 0, 1, 20, '#7978bf')
    col(-10, 2, 22, 1, '#6f9ccc')
    col(-10, 5, 22, 1, '#7986b8')
    col(6, 0, 7, h / scale, steel)
    for (let j = 0; j < .4 * h / scale / 4; j++) {
      col(-9, 9 + j * 4, 13, 1, '#57588e')
      col(j % 4 ? -9 : 0, 9 + j * 4, j % 3 + 1, 1, '#7c87b4')
      col(8, 9 + j * 4, 3, 1, '#525487')
    }
  }

  function tank(x, y, unit, dark, light) {
    const post = 6 * unit
    const lower = y - post
    line(x - post, y, x + post, lower, dark)
    line(x - post, lower, x + post, y, dark)
    for (const d of [-1, 1]) box(x + d * post, lower, unit, post, dark)
    box(x - 9 * unit, y - 20 * unit, 18 * unit, 15 * unit, dark)
    box(x - 8 * unit, y - 20 * unit, 5 * unit, 14 * unit, light)
    for (let k = 0; k < 5; k++) box(x - (10 - 2*k)*unit, y - (20 + k)*unit, (20 - 4*k)*unit, unit, dark)
    for (const a of [7, 16]) box(x - 9 * unit, y - a * unit, 18 * unit, 1, dark)
  }

  // Four independently seeded rows. Warm windows get rarer near the camera.
  const blocks = [
    ['#8b679a', '#755d94', ['#b07da9', '#b285bd','#967ab0']],
    ['#4c4886', '#403e79', ['#997aa8','#7377b5','#d797a9','#7876b0']],
    ['#292c5f', '#212454', ['#595c9a','#616199','#a76e95','#4384a5','#db986f']],
    ['#171c43', '#111632', ['#343968','#424a80','#a26f78','#428899','#c18868']]
  ]
  for (const [layer, [wall, shade, windows]] of blocks.entries()) {
    if (layer === 1) landmarks()
    seed = 376 * (layer + 1)
    const step = (layer * 2 + 3) * scale
    for (let x = -step; x < w;) {
      const width = round(step * (3 + int(5)))
      const middle = (x + width / 2) / w
      const hill = Math.cos(4 * Math.PI * middle)
      const roof = round(h * (.609 + layer * .083 - hill * .025 + (random() - .5) * .14))
      const side = round(width * .3)
      box(x, roof, width, h - roof, wall)
      box(x + width - side, roof, side, h - roof, shade)
      const rooftop = int(6)
      if (rooftop < 2) box(x + side, roof - step, width * .48, step, shade)
      if (rooftop === 2 && layer > 1 && width > scale * 37) tank(x + width / 2, roof, scale * .74, shade, wall)
      if (rooftop === 3) {
        line(x + side, roof, x + side, roof - 3 * step, shade)
        if (layer > 0) beacon(x + side, roof - 3 * step)
      }
      if (rooftop === 4 || layer === 3) box(x - 1, roof, width + 2, 2 * scale, shade)
      const wide = int(3) === 1
      const accent = pick(windows)
      if (layer > 0 && rooftop === 5) {
        box(x + side, roof - 3 * scale, side, 3 * scale, shade)
        box(x, roof + 1, width - side, 1, accent)
        box(x + width - side, roof, 1, step * 5, shade)
      }
      const rowStep = max(step, 2)
      for (let y = roof + rowStep; y < h; y += rowStep) {
        for (let i = .5; i < width / rowStep - .7; i++) {
          if (random() > .43 - layer * .065) continue
          const glass = random() < .62 ? accent : pick(windows)
          box(x + i * rowStep, y, rowStep * (wide ? .68 : .32), rowStep * .4, glass)
        }
      }
      x += width + int(2 + layer * 2)
    }
  }
  const haze = ctx.createLinearGradient(0, h * .69, 0, h)
  haze.addColorStop(0, '#14173700')
  haze.addColorStop(1, '#090d26c0')
  box(0, h * .69, w, h * .31, haze)
  // A little roof overlooking the skyline and the last stretch of a utility line.
  const ink = '#0c1029', trim = '#161b3b'
  const floorY = h * .869
  const end = w * (portrait ? .24 : .171)
  box(0, floorY, end, h - floorY, ink)
  box(0, floorY - 2, end + 3, 2, trim)
  tank(round(end * .47), floorY, scale * 1.4, ink, '#232648')
  for (let x = 0; x < end; x += scale * 11) box(x, floorY - 8 * scale, 1, 8 * scale, ink)
  box(0, floorY - 8 * scale, end, 1, ink)
  for (let x = 2; x < end - 8 * scale; x += scale * 13) {
    const lastLight = x + 21 * scale > end
    box(x, floorY + 10 * scale, 8 * scale, 7 * scale, lastLight ? '#c27e65' : trim)
    if (lastLight) {
      glow(x + 4 * scale, floorY + 14 * scale, 12 * scale, '#fa8c5c')
      box(x, floorY + 10 * scale, 8 * scale, 2 * scale, '#714456')
    }
    box(x + 4 * scale, floorY + 10 * scale, 1, 7 * scale, ink)
  }
  const poleX = round(.949 * w), poleY = round(.665 * h)
  box(poleX - 2 * scale, poleY, 4 * scale, h - poleY, ink)
  box(poleX - 2 * scale, poleY, 1, h - poleY, trim)
  for (const offset of [6, 14]) {
    box(poleX - 12 * scale, poleY + offset * scale, 24 * scale, 2 * scale, ink)
    for (const dx of [-9, -5, 5, 9]) box(poleX + dx * scale, poleY + (offset - 3) * scale, 2 * scale, 3 * scale, ink)
  }
  const left = round(poleX - .4 * w)
  box(left - 1, poleY + h * .086, 3, h * .32, ink)
  for (const dy of [0, 7, 18]) {
    for (let x = left; x < w; x++) {
      const t = (poleX - x) / (poleX - left)
      const curve = t > 0 ? t * (1 - t) * (34 + dy) * scale + t * h * .086 : t * h * .21
      box(x, poleY + curve + (4 + dy) * scale, 1, 1, ink)
    }
  }
  ctx.restore()
}
