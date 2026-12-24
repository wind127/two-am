// Original pixel banners. No labels or resident data enter the artwork.
const colors = ['#ff9fba', '#ffca72', '#bba6ff', '#83d5ff', '#91ecb9', '#ffad7e']
const ink = '#111331'
const cream = '#fff6d7'
const width = 264
const { floor, round, sin, cos, PI } = Math

function brush(c) {
  function box(x, y, w, h, color) {
    c.fillStyle = color
    c.fillRect(round(x), round(y), w, h)
  }
  function dot(x, y, color) {
    box(x, y, 1, 1, color)
  }
  function line(x, y, x2, y2, color) {
    const n = Math.max(Math.abs(x2 - x), Math.abs(y2 - y), 1)
    for (let i = 0; i <= n; i++) dot(x + ((x2 - x) * i) / n, y + ((y2 - y) * i) / n, color)
  }
  function disk(x, y, r, color) {
    for (let j = -r; j <= r; j++) {
      const dx = floor(Math.sqrt((r + 0.4) ** 2 - j * j))
      box(x - dx, y + j, 2 * dx + 1, 1, color)
    }
  }
  function glow(x, y, r, color) {
    const light = c.createRadialGradient(x, y, 0, x, y, r)
    light.addColorStop(0, color + '94')
    light.addColorStop(1, color + '00')
    box(x - r, y - r, 2 * r, 2 * r, light)
  }
  function glint(x, y, color, size = 2) {
    box(x - size, y, 1 + size * 2, 1, color)
    box(x, y - size, 1, 1 + size * 2, color)
    dot(x, y, cream)
  }
  function gradient(y, h, palette) {
    const fill = c.createLinearGradient(0, y, 0, y + h)
    palette.forEach((color, i) => fill.addColorStop(i / (palette.length - 1), color))
    box(0, y, width, h, fill)
  }
  function moon(x, y, r) {
    glow(x, y, r * 3, '#f9bf77')
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) {
        if (i * i + j * j <= r * r && (i - 4) ** 2 + (j + 3) ** 2 >= (r - 1) ** 2)
          dot(x + i, y + j, j > r / 2 ? '#ffc789' : '#ffe7a4')
      }
  }
  return { box, dot, line, disk, glow, glint, gradient, moon }
}

function twilight(p, horizon) {
  const { box, dot, glint, gradient } = p
  gradient(0, horizon, ['#11163e', '#373576', '#7758a0', '#f5a896'])
  for (let i = 0; i < 92; i++) {
    const x = (i * 733) % width,
      y = 2 + ((i * i * 17 + i * 13) % floor(horizon * 0.67))
    if (i % 17 === 2) glint(x, y, '#e4cbfb', 1)
    else dot(x, y, i % 3 ? '#f9cbf67a' : '#d7e6ff')
  }
  for (let i = 0; i < 14; i++) {
    const x = (i * 43) % width,
      y = horizon - 12 - ((i * 17) % 28)
    box(x, y, 12 + i, 1, '#f1a4cd69')
    box(x + 3, y - 1, 7 + i, 1, '#ebaddf58')
    box(x + 6, y - 2, 4 + i, 1, '#ffb4be30')
  }
  for (let layer = 0; layer < 2; layer++) {
    for (let x = 0; x < width; x += 8) {
      const y = horizon - 7 - (((x + 13 * layer) * 37) % 19) + layer * 5
      const shade = layer ? '#332d66' : '#69508c'
      box(x, y, 9, horizon - y, shade)
      if (x % 24 === 8) box(x + 2, y - 5, 2, 5, shade)
      if (x % 32 === 0) box(x + 2, y + 3, 4, 1, '#cc83a1')
    }
  }
}

// The outlines, signs and roofs retain their hue at zero occupancy. Only the
// sixteen panes per facade encode counts. Exact numbers live in the UI.
function rooftop(p, x, y, index, color) {
  const { box, dot, line, disk, glint } = p
  const trim = '#534b81'
  if (index === 0) {
    box(x + 8, y - 12, 4, 12, ink)
    for (let i = 0; i <= 15; i++) {
      box(x - i, y - 15 + i, i * 2 + 1, 1, ink)
      if (i >= 3) box(x - i + 3, y - 15 + i, 2 * i - 5, 1, '#884975')
      dot(x - i, y - 16 + i, color)
      dot(x + i, y - 16 + i, color)
    }
    for (let i = 0; i < 4; i++) box(x - 3 + i, y - 8 + i, 7 - 2 * i, 1, color)
    box(x - 3, y - 9, 3, 1, color)
    box(x + 1, y - 9, 3, 1, color)
  } else if (index === 1) {
    box(x - 10, y - 5, 20, 5, ink)
    box(x - 5, y - 9, 10, 4, ink)
    box(x - 8, y - 4, 16, 2, trim)
    box(x - 3, y - 8, 6, 2, color)
    box(x - 1, y - 15, 2, 7, ink)
    glint(x, y - 15, color)
    for (const i of [-1, 1]) box(x + 12 * i, y - 6, 1, 5, color)
  } else if (index === 2) {
    box(x - 14, y - 6, 13, 6, ink)
    box(x - 13, y - 5, 11, 3, trim)
    box(x - 11, y - 10, 2, 5, ink)
    box(x + 3, y - 8, 1, 8, ink)
    box(x + 10, y - 8, 1, 8, ink)
    box(x - 1, y - 18, 16, 14, ink)
    box(x, y - 17, 14, 12, '#8173b9')
    box(x + 1, y - 16, 12, 10, '#302950')
    disk(x + 6, y - 11, 4, color)
    disk(x + 8, y - 13, 4, '#302950')
    glint(x + 10, y - 12, cream, 1)
    for (let i = 0; i < 3; i++) box(x - 11 + i * 3, y - 4, 1, 2, ink)
  } else if (index === 3) {
    for (let j = 0; j < 5; j++) line(x - 2, y - 7 - j, x + 15, y - 17 - j, ink)
    line(x - 2, y - 12, x + 15, y - 22, color)
    box(x + 14, y - 23, 3, 8, ink)
    box(x + 16, y - 22, 1, 6, color)
    disk(x, y, 14, ink)
    disk(x, y, 12, '#396998')
    for (let i = 0; i < 4; i++) line(x - 5 + i, y - 11, x - 10 + i, y - 2, '#75b7d1')
    box(x - 1, y - 13, 2, 13, ink)
  } else if (index === 4) {
    for (let i = 0; i < 9; i++) {
      box(x - 6 - i, y - 14 + i, 2 * i + 13, 1, ink)
      box(x - 5 - i, y - 13 + i, 2 * i + 11, 1, '#458a82')
    }
    box(x - 14, y - 5, 29, 6, ink)
    for (let i = -2; i <= 2; i++) {
      box(x + i * 5 - 1, y - 6, 3, 5, color)
      line(x + i * 5, y - 6, x + i * 2, y - 13, ink)
    }
    glint(x + 4, y - 16, cream)
  } else {
    box(x - 10, y - 11, 21, 11, ink)
    box(x - 8, y - 10, 17, 9, '#e6766a')
    box(x - 6, y - 9, 13, 7, color)
    box(x - 3, y - 8, 7, 5, '#fff4ad')
    for (const i of [-5, 5]) box(x + i, y - 11, 1, 11, ink)
    for (let i = 0; i < 9; i++) box(x - i, y - 20 + i, 2 * i + 1, 1, ink)
    box(x, y - 24, 1, 5, ink)
    glint(x, y - 24, color, 1)
    box(x - 11, y - 12, 23, 1, color)
  }
}

function building(p, index, count, selected) {
  const { box, dot, glow, glint } = p
  const x = 22 + index * 44
  const y = [45, 32, 43, 48, 39, 44][index]
  const top = [29, 17, 25, 25, 23, 20][index]
  const color = colors[index]
  const side = ['#814465', '#746074', '#61538f', '#3e5c8d', '#426470', '#804860'][index]
  rooftop(p, x, y, index, color)
  box(x - 16, y, 33, 88 - y, ink)
  box(x - 15, y + 1, 31, 87 - y, '#29264f')
  box(x - 14, y + 2, 28, 85 - y, side)
  box(x - 12, y + 2, 25, 85 - y, '#2d2954')
  box(x - 17, y, 35, 4, ink)
  box(x - 16, y + 1, 33, 1, color)
  box(x - 16, y + 2, 33, 1, side)
  const step = floor((87 - y - 4) / 4)
  for (let row = 0; row < 4; row++) {
    const wy = y + 5 + step * row
    if (index === 0 || index === 2 || index === 5) box(x - 16, wy + step - 2, 33, 1, '#736292')
    for (let col = 0; col < 4; col++) {
      const wx = x - 12 + 7 * col
      const active = ((row * 4 + col) * 7) % 16 < count
      box(wx - 1, wy - 1, 6, step - 2, ink)
      box(wx, wy, 4, step - 4, active ? color : '#42416b')
      box(wx, wy, 4, 1, active ? cream : '#56517f')
      if (index === 1 || index === 4) box(wx + 2, wy, 1, step - 4, ink + '88')
      if (active) {
        glow(wx + 2, wy + 2, 6, color)
        dot(wx + 1, wy + 1, cream)
      }
    }
  }
  const base = y + 4 * step + 2
  for (let i = -13; i <= 13; i += 5) box(x + i, base, 2, 1, side)
  for (const dx of [-14, 14]) for (let dy = y + 4; dy < 86; dy += 5) dot(x + dx, dy, color + '90')
  if (selected) {
    glow(x, top - 7, 15, color)
    for (let i = 0; i < 6; i++) box(x - 5 + i, top - 11 + i, 11 - 2 * i, 1, cream)
    for (const side of [-1, 1]) {
      box(x + 16 * side, y + 2, 1, 85 - y, color)
      glint(x + 17 * side, y + 1, cream)
    }
    box(x - 18, 87, 37, 2, cream)
  }
}

function paint(canvas, height, draw) {
  const ctx = canvas.getContext('2d')
  ctx.save()
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0)
  try {
    draw(brush(ctx))
  } finally {
    ctx.restore()
  }
}

export function drawDistrict(canvas, counts, selected) {
  paint(canvas, 116, (p) => {
    const { box, gradient, dot, glint } = p
    twilight(p, 87)
    p.moon(178, 11, 7)
    for (const x of [23, 93]) {
      for (let j = 0; j < 14; j++) dot(x + j, 13 - round(j * 0.42), '#b6d5f77e')
      glint(x, 13, cream, 1)
    }
    box(0, 86, width, 7, ink)
    colors.forEach((color, i) => {
      building(p, i, counts[i], i === selected)
      const x = i * 44 + 1
      box(x, 77, 1, 10, ink)
      box(x - 2, 76, 5, 5, ink)
      box(x - 1, 77, 3, 3, '#ffcc9e')
      box(x - 1, 85, 3, 2, ink)
      p.glow(x, 78, 5, '#ffb78b')
    })
    box(0, 90, width, 1, '#9d7191')
    gradient(93, 23, ['#474286', '#1b2451', '#101639'])
    for (let i = 0; i < 6; i++) {
      const x = 22 + 44 * i
      const shine = i === selected ? 4 : counts[i] > 0 ? 2 : 1
      for (let j = 0; j < 20; j++) {
        const dx = round(5 * sin(i * 3 + j * 1.3))
        const span = floor(13 - j * 0.56)
        const color = colors[i] + Math.max(17, floor((20 - j) * shine * 2.75)).toString(16)
        if (j % 4 !== 2) box(x + dx - span, 93 + j, 2 * span, 1, color)
        dot(x + round(10 * cos(i + j * 1.3)), 94 + j, '#e4bff84a')
      }
      if (i === selected) glint(x + 1, 100, cream)
    }
    for (let i = 0; i < 110; i++)
      box((i * 73) % width, 94 + ((i * i + 17 * i) % 22), 1 + (i % 5), 1, i % 3 ? '#98d8ff47' : '#1615387c')
  })
}

function clock(p, x, y, ready) {
  const { disk, box, dot, line, glint } = p
  const gold = '#ffc578'
  disk(x, y - 21, 4, ink)
  disk(x, y - 21, 2, gold)
  dot(x, y - 21, ink)
  box(x - 3, y - 19, 7, 5, ink)
  box(x - 2, y - 18, 5, 3, gold)
  disk(x, y, 18, ink)
  disk(x, y, 17, '#b16b5a')
  disk(x, y - 1, 16, gold)
  disk(x, y, 14, ink)
  disk(x, y, 13, '#ffe4a9')
  disk(x, y + 1, 12, '#fff3d0')
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6
    line(
      x + round(cos(a) * 11),
      y + round(sin(a) * 11),
      x + round(cos(a) * 12),
      y + round(sin(a) * 12),
      '#733956'
    )
  }
  line(x, y, x + 6, y - 4, ink)
  line(x, y, x - (ready ? 0 : 6), y - (ready ? 9 : 7), ink)
  disk(x, y, 1, '#ee6a56')
  glint(x + 13, y - 11, cream)
}

function envelope(p, ready) {
  const { box, line, disk, glint } = p
  const x = 130
  const y = ready ? 31 : 18
  const edge = '#b76a64'
  box(x - 51, y + 1, 103, 51, ink)
  box(x - 49, y + 2, 99, 48, ready ? edge : '#ffddac')
  // Unsealed flap behind a raised sheet of stationery.
  if (ready) {
    for (let i = 0; i < 25; i++) {
      box(x - 2 * i - 1, y - 24 + i, 3 + 4 * i, 2, ink)
      if (i > 1) box(x - 2 * i + 1, y - 24 + i, 4 * i - 1, 2, '#bd686a')
    }
    box(x - 40, 9, 81, 49, ink)
    box(x - 39, 10, 79, 48, '#fff2d1')
    for (let i = 0; i < 7; i++) box(x - 33, 16 + 5 * i, [34, 46, 50, 55, 42, 51, 50][i], 1, '#aa7782')
    for (let i = 0; i < 6; i++) box(x + 22 + i, 20 + i, 11 - 2 * i, 1, '#e8756b')
    box(x + 23, 18, 4, 2, '#e8756b')
    box(x + 29, 18, 4, 2, '#e8756b')
    glint(x - 42, 10, cream, 3)
    glint(x + 42, 16, '#fff5a4', 3)
  }
  for (let i = 0; i < 49; i++) {
    const half = round(i * 1.95)
    if (i <= 24) {
      box(x - 49, y + i + 2, half + 1, 1, '#eeab82')
      box(x + 49 - half, y + i + 2, half + 1, 1, '#eeab82')
    } else box(x - 49, y + i + 2, 99, 1, '#eeab82')
  }
  for (let i = 0; i < 26; i++) {
    const h = round(i * 1.96)
    box(x - h, y + i + 24, h * 2 + 1, 1, edge)
    if (h > 1) box(x - h + 2, y + i + 24, h * 2 - 3, 1, '#ffe2af')
    if (!ready) {
      box(x - h, y + 27 - i, h * 2 + 1, 1, edge)
      if (h > 1) box(x - h + 2, y + 27 - i, h * 2 - 3, 1, '#fff4d6')
    }
  }
  for (const dy of [2, 46]) {
    if (ready && dy === 2) continue
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 3; j++) box(x - 47 + i * 8 + j, y + dy + j, 5, 1, i % 2 ? '#5382a6' : '#ec7766')
  }
  if (ready) {
    disk(x, y + 30, 8, ink)
    disk(x, y + 30, 7, '#38878a')
    disk(x, y + 30, 5, '#83ddbb')
    glint(x, y + 30, cream, 4)
  } else {
    disk(x, y + 26, 9, '#97485a')
    disk(x, y + 25, 8, '#f87861')
    disk(x, y + 25, 6, '#c44657')
    box(x - 2, y + 21, 5, 5, '#fff2b4')
    box(x - 1, y + 22, 3, 4, '#c44657')
    box(x - 3, y + 24, 7, 5, '#ffe9a7')
    box(x, y + 25, 1, 3, '#954252')
  }
  line(x - 49, y + 50, x + 49, y + 50, '#da8f6e')
}

export function drawEnvelope(canvas, ready = false) {
  paint(canvas, 88, (p) => {
    const { line, dot, box, glint, glow } = p
    twilight(p, 88)
    p.moon(29, 20, 10)
    // A dotted flight path approaching a folded paper plane.
    for (let i = 0; i < 50; i++) {
      if (i % 5 < 3) dot(i, 61 - 17 * sin(i * 0.048), cream)
    }
    for (let i = 0; i < 24; i++) {
      const x = 44 + i
      const y = 41 - round((i * 10) / 23)
      const fold = i < 9 ? 41 + round(i / 3) : 44 - round(((i - 9) * 13) / 14)
      line(x, y, x, fold, '#fff0ca')
      if (i >= 9) line(x, fold, x, 49 - round(((i - 9) * 18) / 14), '#c17779')
    }
    for (let i = 0; i < 13; i++) {
      const end = i < 6 ? 43 + i : 49 - round(((i - 6) * 18) / 6)
      line(55 + i, 43 - i, 55 + i, end, '#ffe5bc')
    }
    line(53, 44, 67, 31, ink)
    glint(52, 27, '#b0ebff')
    glow(129, 39, 76, ready ? '#ffc474' : '#ff9995')
    envelope(p, ready)
    // The clock and the rippling postmark travel outside the letter.
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 53; i++) dot(211 + i, 39 + k * 6 + round(sin(i / 7) * 3), '#ffdf9fb5')
    clock(p, 203, 44, ready)
    box(0, 87, width, 1, '#141433')
    if (ready) {
      glint(76, 29, cream)
      glint(188, 14, '#ffd996')
      glint(170, 4, '#fffad5')
    }
  })
}
