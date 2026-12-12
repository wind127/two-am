// Architecture and furniture are layered back to front. Layout 1 is mirrored
// by drawRoom, so all scenes can use the same anchors for the activity and pet.
function throughGlass(p, x, y, w, h) {
  const { r, line, sparkle, frame, weather } = p
  if (weather === 'meteor') {
    const dx = x + w - 17 - frame * 2
    const dy = y + 8 + frame
    line(dx, dy, dx + 12, dy - 6, '#b1dcffa2')
    sparkle(dx, dy, '#ffe7c3')
    return
  }
  if (!['rain', 'storm', 'snow'].includes(weather)) return
  const snow = weather === 'snow'
  const storm = weather === 'storm'
  r(x, y, w, h, snow ? '#b5efff29' : storm ? '#14123773' : '#2762a22f')
  const count = Math.floor((w * h) / (storm ? 86 : 130))
  for (let i = 0; i < count; i++) {
    const drift = snow ? Math.round(2 * Math.sin((frame * Math.PI) / 6 + i)) : 0
    const dx = x + 1 + ((i * 29 + drift + 2) % (w - 5))
    const dy = y + 1 + ((i * 17 + Math.floor(((h - 6) * frame) / 12)) % (h - 6))
    if (snow) {
      if (i % 6 === 1) sparkle(dx, dy, '#d0ebff')
      else r(dx, dy, 1, 1, '#fff6ebc0')
    } else line(dx, dy + 4, dx + (storm ? 2 : 1), dy, '#aed4ff82')
  }
}

function windowView(p, x, y, w, h, divisions) {
  const { r, oval, box, line, sparkle, ink, wood, edge, sky, frame, layout } = p
  box(x - 3, y - 3, w + 6, h + 7, wood)
  r(x - 1, y - 1, w + 2, h + 2, ink)
  const bottom = y + h,
    horizon = bottom - Math.floor(h / 3)
  r(x, y, w, h, '#1d204e')
  r(x, y + 6, w, h - 6, '#2b3571')
  r(x, y + 13, w, h - 13, '#404d99')
  r(x, horizon - 8, w, h + y - horizon + 8, sky)
  r(x, horizon - 2, w, 6, '#ffa8c94c')
  for (let i = 0; i < w / 4; i++) {
    const sx = x + 2 + ((i * 17) % (w - 4)),
      sy = y + 2 + ((i * 23) % (horizon - y - 6))
    if (i % 6 === 0 && (i + frame) % 12 < 4) sparkle(sx, sy, '#fff9d4')
    else r(sx, sy, 1, 1, i % 3 ? '#b3ddff' : '#fce0a0')
  }
  const mx = x + [15, 18, 39][layout],
    my = y + (layout === 2 ? 18 : 10)
  oval(mx, my, 8, 8, '#f1e0ff22')
  oval(mx, my, 5, 5, '#fff5cb')
  oval(mx + 2, my - 2, 4, 4, '#333974')
  // Rooftops and TV antennae in two layers.
  for (let i = 0; i < w; i += 6) {
    const height = ((i * 7) % 13) + 5
    r(x + i, horizon - height + 11, Math.min(8, w - i), height, '#3a427e')
  }
  for (let i = 0; i < w; i += 9) {
    const top = horizon - ((i * 7) % 11) + 6
    r(x + i, top, Math.min(9, w - i), bottom - top, '#202952')
    r(x + i, top, 1, bottom - top, '#31386b')
    if (i < w - 4 && top <= horizon + 1) {
      r(x + i + 3, top - 6, 1, 6, '#222d5c')
      r(x + i + 3, top - 7, 1, 1, frame < 9 ? '#fa7385' : '#c74f71')
    }
    for (let j = 0; j < 8; j++) {
      const dx = i + 2 + ((j * 3) % 6),
        wy = top + 3 + Math.floor(j / 2) * 4
      if (dx + 2 > w || wy + 2 > bottom) continue
      r(x + dx, wy, 2, 2, ['#fca573', '#6595cf', '#393f6e', '#ffe391', '#363d71'][(j * 7 + i) % 5])
    }
  }
  throughGlass(p, x, y, w, h)
  if (layout === 2) {
    r(x, bottom - 24, w, 3, ink)
    r(x, bottom - 24, w, 1, '#6579a9')
    for (let i = 0; i < w; i += 10) r(x + i, bottom - 21, 2, 21, ink)
  }
  for (let i = 1; i < divisions; ++i) {
    const dx = x + Math.floor((i * w) / divisions)
    r(dx - 1, y, 3, h, ink)
    r(dx + 1, y, 1, h, wood)
    line(dx + 3, y + 14, dx + 12, y + 5, '#c3e6ff35')
    line(dx + 6, y + 14, dx + 15, y + 5, '#c3e6ff35')
  }
  if (layout !== 2) r(x, y + 16, w, 2, ink)
  r(x - 5, bottom + 1, w + 10, 4, ink)
  r(x - 4, bottom + 1, w + 8, 1, edge)
  r(x - 3, bottom + 2, w + 6, 2, wood)
}

function drapes(p, x, w, bottom) {
  const { r, line, ink, drape, high, cloth, edge } = p
  r(x - 4, 6, w + 8, 2, ink)
  for (const side of [1, -1]) {
    const sx = side === 1 ? x : x + w
    for (let dx = 0; dx < 16; ++dx) {
      const length = [
        bottom,
        bottom + 1,
        bottom,
        bottom - 1,
        bottom - 1,
        bottom - 2,
        bottom - 3,
        34,
        31,
        29,
        27,
        25,
        22,
        19,
        16,
        12,
      ][dx]
      const tint = [ink, drape, cloth, cloth, drape, drape, cloth, cloth][dx % 8]
      r(sx + dx * side, 8, 1, length - 8, tint)
      r(sx + dx * side, length, 1, 1, ink)
    }
    for (let i = 0; i < 3; i++) line(sx + (6 + i * 4) * side, 9, sx + (1 + i * 2) * side, 29 - i * 2, high)
    r(side === 1 ? sx : sx - 7, 34, 8, 2, edge)
    r(sx + 6 * side, 36, 1, 5, edge)
  }
}

function lamp(p, x, y) {
  const { r, oval, lit, ink, wood, edge } = p
  if (lit) {
    oval(x, y, 25, 22, '#ffb04820')
    oval(x, y, 19, 17, '#ffbe5029')
    oval(x, y, 13, 11, '#ffd7543e')
    for (let i = 0; i < 14; i++) r(x - 7 - i * 2, y + 2 + i * 3, 15 + i * 4, 3, '#ffdb7e23')
  }
  r(x - 1, 0, 2, y - 8, ink)
  r(x - 2, y - 9, 4, 4, ink)
  r(x - 1, y - 9, 2, 3, wood)
  oval(x, y + 1, 3, 3, lit ? '#fffedb' : wood)
  for (let i = 0; i < 6; i++) {
    r(x - 4 - i, y - 6 + i, 9 + i * 2, 1, ink)
    if (i) r(x - 3 - i, y - 6 + i, 7 + i * 2, 1, lit ? '#ef7838' : wood)
    if (i) r(x - 1 - i, y - 6 + i, 3, 1, lit ? '#ffc256' : edge)
  }
  r(x - 10, y, 21, 2, ink)
  r(x - 9, y, 19, 1, lit ? '#fff992' : edge)
  r(x + 7, y + 2, 1, 8, '#5b3c57')
  r(x + 6, y + 9, 3, 2, '#5b3c57')
  if (lit) {
    oval(x, y + 3, 8, 5, '#ffffbc48')
    r(x - 7, y - 1, 15, 1, '#ffad45')
    r(x - 5, y - 2, 10, 1, '#ffd860')
  }
}

function fairyLights(p, x, end, top, sag) {
  const { r, oval, ink, frame, lit } = p
  for (let i = 0; i <= end - x; i++) {
    const px = x + i,
      py = top + Math.round(Math.sin((i / (end - x)) * Math.PI) * sag)
    r(px, py, 1, 1, ink)
    if (i % 9 !== 4) continue
    r(px, py, 1, 3, ink)
    const color = ['#ffe996', '#ffad90', '#85f4f6'][((i - 4) / 9) % 3]
    if (lit) oval(px, py + 3, (i + frame) % 4 ? 3 : 4, 3, '#ffcb4938')
    r(px - 1, py + 2, 3, 2, lit ? color : '#8f88c1')
    r(px, py + 3, 1, 2, lit ? '#ffffc7' : '#a9b1d7')
  }
}

function books(p, x, base, n) {
  const { r, ink, high, edge } = p
  for (let i = 0; i < n; i++) {
    const h = [10, 12, 11, 9, 10, 12, 8][i % 7],
      dx = x + i * 4
    r(dx, base - h, 4, h, ink)
    r(dx, base - h + 1, 3, h - 1, [high, '#82b691', '#da665e', edge, '#a582bb', '#d18f59'][i % 6])
    r(dx, base - h + 3, 3, 1, '#ffdeb8')
    r(dx, base - 2, 3, 1, '#54304b91')
    r(dx, base - h + 1, 1, h - 2, '#23305b48')
  }
}

function plant(p, x, base) {
  const { r, oval, line, box, ink } = p
  for (const [dx, h] of [
    [-9, 22],
    [9, 23],
    [-5, 32],
    [3, 36],
    [8, 29],
    [1, 25],
    [-7, 18],
    [8, 17],
  ]) {
    const lx = x + dx,
      ly = base - h,
      dir = Math.sign(dx)
    line(x, base - 9, lx, ly, ink)
    line(x + 1, base - 9, lx + 1, ly, '#66844c')
    oval(lx, ly, 5, 4, '#243942')
    oval(lx, ly - 1, 4, 3, '#387056')
    r(lx - 3, ly - 3, 6, 2, '#69a961')
    r(lx - 2, ly - 4, 4, 1, '#bddd74')
    line(lx + dir, ly - 1, lx - dir * 3, ly + 2, '#94c868')
  }
  box(x - 7, base - 10, 15, 11, '#c05d49')
  box(x - 9, base - 12, 19, 5, '#f79458')
  r(x - 7, base - 11, 15, 1, '#ffe299')
  r(x + 2, base - 7, 4, 6, '#f6844d')
  r(x - 6, base - 7, 3, 6, '#813854')
}

function vine(p, x, y, length) {
  const { r, line } = p
  for (let i = 0; i < length; i++) {
    const dx = x + Math.round(1.5 * Math.sin(i / 4))
    r(dx, y + i, 1, 1, '#294448')
    if (i % 4 !== 0) continue
    const side = i % 8 ? -1 : 1
    line(dx, y + i, dx + 4 * side, y + i + 2, '#305348')
    line(dx + side, y + i, dx + 4 * side, y + i + 1, '#78a45a')
    line(dx + side, y + i + 1, dx + 4 * side, y + i + 3, '#467e54')
  }
}

function landscape(p, x, y, w, h) {
  const { r, box, oval, wood, edge } = p
  box(x, y, w, h, wood)
  r(x + 2, y + 2, w - 4, h - 4, edge)
  r(x + 3, y + 3, w - 6, h - 6, '#db8174')
  oval(x + w - 8, y + 6, 2, 2, '#ffe596')
  for (let i = 3; i < w - 3; i++) {
    const ht = Math.max(1, Math.floor(h / 2) - Math.abs(Math.floor(w / 2) - i))
    r(x + i, y + h - 3 - ht, 1, ht, '#3b4169')
    if (ht > h / 2 - 3) r(x + i, y + h - 3 - ht, 1, 2, '#fff5d3')
  }
}

// The three keepsakes share the sideboard. Keep them in its 38 × 40 px bay,
// behind the resident and clear of the pet on the floor.
function rabbitLamp(p) {
  const { r, oval, box, sparkle, lit, ink, edge, frame } = p
  if (lit) {
    oval(139, 36, 19, 20, '#ffce692f')
    oval(139, 36, 16, 17, '#ffe19055')
    sparkle(125, 23, frame < 6 ? '#fff9be' : '#ffcc75')
    sparkle(154, 30, frame < 6 ? '#ffcc75' : '#fff9be')
  }
  box(126, 50, 26, 6, ink)
  r(127, 51, 24, 1, edge)
  r(128, 52, 22, 2, '#8f4d51')
  r(137, 52, 4, 2, lit ? '#ffffab' : '#c07163')
  // A ceramic moon behind a small pair of ears.
  oval(139, 36, 15, 15, '#73364b')
  oval(139, 36, 14, 14, '#f89a45')
  oval(138, 35, 13, 13, lit ? '#fff591' : '#d8864c')
  oval(135, 31, 7, 7, lit ? '#fff9bd' : '#e69766')
  for (const [x, y] of [
    [128, 35],
    [131, 29],
    [146, 27],
  ])
    oval(x, y, 1, 1, '#ffbf62')
  for (const x of [136, 142]) {
    oval(x, 36, 3, 7, '#7e394e')
    oval(x, 36, 2, 6, '#fff7eb')
    r(x, 32, 1, 6, '#ff9b8c')
  }
  oval(139, 43, 9, 7, '#7e394e')
  oval(139, 43, 8, 6, '#fff7eb')
  for (const dir of [-1, 1]) {
    r(138 + dir * 4, 41, 2, lit && frame !== 7 ? 3 : 1, ink)
    r(138 + dir * 6, 44, 2, 1, '#ff9287')
    oval(139 + dir * 5, 49, 2, 1, '#fff4db')
  }
  r(138, 44, 2, 1, '#c75b66')
  r(139, 45, 1, 1, '#a4475c')
}

function cherryTree(p) {
  const { r, line, oval, box, ink, frame, lit } = p
  // A glazed indigo pot, twisted trunk and clusters of five-petal flowers.
  box(129, 48, 19, 8, '#30538b')
  box(126, 46, 25, 5, '#649cb9')
  r(128, 47, 21, 1, '#c8f4de')
  r(131, 51, 3, 3, '#82bdc8')
  r(136, 52, 6, 1, '#f5c667')
  oval(138, 46, 9, 2, '#467458')
  oval(135, 45, 4, 1, '#8ebd5e')
  for (const [x, y, tx, ty] of [
    [137, 46, 141, 38],
    [141, 38, 138, 29],
    [140, 41, 131, 35],
    [131, 35, 129, 28],
    [140, 37, 150, 28],
    [142, 34, 151, 33],
    [139, 32, 145, 23],
  ]) {
    for (const dx of [-1, 0, 1]) line(x + dx, y, tx + dx, ty, dx ? ink : '#ab6257')
  }
  for (const [x, y, s] of [
    [132, 26, 6],
    [147, 25, 6],
    [138, 22, 6],
    [150, 31, 6],
    [137, 29, 6],
    [126, 31, 5],
  ]) {
    oval(x, y, s + 1, s, '#873567')
    oval(x, y - 1, s, s - 2, '#d64779')
    for (const [dx, dy] of [
      [-3, 0],
      [0, -3],
      [2, 0],
    ]) {
      oval(x + dx, y + dy, 2, 2, '#ff89a4')
      r(x + dx - 1, y + dy - 1, 3, 1, '#ffd1bc')
      r(x + dx - 1, y + dy, 1, 1, '#fff1d7')
    }
  }
  if (lit)
    for (let i = 0; i < 3; i++) {
      const phase = (frame + i * 4) % 12
      const x = [125, 147, 153][i] + Math.round(Math.sin(phase * 0.65) * 2)
      r(x, 35 + Math.floor(phase * 1.6), 2, 1, '#ffb4c3')
      r(x + (phase % 2), 36 + Math.floor(phase * 1.6), 1, 1, '#ff779a')
    }
}

function orrery(p) {
  const { r, oval, box, sparkle, ink, frame, lit } = p
  const brass = '#d8804e',
    gold = '#ffd976'
  box(135, 40, 8, 13, brass)
  box(127, 51, 24, 5, brass)
  r(129, 52, 20, 1, gold)
  r(138, 47, 2, 4, gold)
  function orbit(start, sign) {
    for (const outline of [true, false]) {
      for (let i = start; i < start + 60; i++) {
        const angle = (i * Math.PI) / 60
        const x = Math.round(16 * Math.cos(angle)),
          y = Math.round(5 * Math.sin(angle) + sign * x * 0.46)
        if (outline) r(138 + x, 33 + y, 3, 3, '#7d3c4b')
        else r(139 + x, 34 + y, 1, 1, i % 20 < 9 ? '#fff4ac' : gold)
      }
    }
  }
  orbit(60, 1)
  orbit(60, -1)
  oval(139, 34, 13, 13, ink)
  oval(139, 34, 12, 12, brass)
  oval(139, 34, 11, 11, '#27215b')
  oval(139, 34, 10, 10, '#40419b')
  oval(137, 32, 8, 8, '#4c80c0')
  oval(135, 30, 5, 5, '#5dbee2')
  for (const [x, y] of [
    [136, 27],
    [134, 31],
    [144, 38],
    [140, 34],
  ])
    r(x, y, 2, 1, '#cef6ff')
  sparkle(138, 31, '#fff4ba')
  sparkle(143, 27, '#fff4ba')
  orbit(0, 1)
  orbit(0, -1)
  if (lit) {
    sparkle(125, 20, frame < 6 ? '#ffc2d7' : '#fff7c5')
    sparkle(152, 17, frame < 6 ? '#fff7c5' : '#ffc2d7')
  }
  const phase = ((lit ? frame : 0) * Math.PI) / 6
  const x = 139 + Math.round(15 * Math.cos(phase))
  const y = 34 + Math.round(5 * Math.sin(phase) + (x - 139) * 0.46)
  oval(x, y, 2, 2, brass)
  oval(x, y, 1, 1, '#fffac8')
}

function cabinet(p) {
  const { r, box, oval, ink, wood, edge, shade, decor, high, frame, glow } = p
  // Low, warm wooden sideboard.
  oval(139, 85, 21, 4, '#16173286')
  r(125, 76, 4, 10, ink)
  r(150, 76, 4, 10, ink)
  box(122, 57, 35, 25, wood)
  for (let i = 0; i < 3; i++) {
    box(124, 59 + i * 7, 31, 7, shade)
    r(125, 60 + i * 7, 29, 1, wood)
    r(137, 61 + i * 7, 5, 2, edge)
    r(127, 63 + i * 7, 8, 1, '#aa708050')
    r(132, 62 + i * 7, 3, 1, '#aa708050')
  }
  box(120, 55, 38, 5, wood)
  r(121, 56, 36, 1, edge)
  if (decor === 0) {
    plant(p, 140, 54)
    vine(p, 151, 3, 18)
    vine(p, 156, 2, 31)
  } else if (decor === 1) {
    box(121, 19, 35, 38, wood)
    for (const y of [21, 39]) {
      r(123, y, 31, 15, ink)
      books(p, 125, y + 15, 7)
      r(122, y + 15, 33, 1, edge)
    }
    box(135, 13, 14, 7, glow)
    oval(142, 12, 9, 4, '#4d935a')
    vine(p, 150, 12, 19)
    vine(p, 143, 13, 10)
  } else if (decor === 2) {
    landscape(p, 128, 12, 22, 15)
    box(120, 32, 38, 24, '#175174')
    r(122, 35, 34, 4, '#25aabd')
    r(122, 39, 34, 6, '#1a809c')
    r(122, 35, 34, 1, '#9af4f2')
    for (let i = 0; i < 8; i++) {
      const x = 122 + ((i * 31) % 33)
      r(x, 49 - (i % 4), 2, 5 + (i % 4), '#38a785')
      r(x, 52, 2, 2, '#e8a47e')
      r(x, 38 + ((i * 3 + 12 - frame) % 12), 1, 1, '#90e7ef')
    }
    for (const [x, y] of [
      [134 + Math.floor(frame / 4), 41],
      [145 + Math.floor(frame / 5), 47],
    ]) {
      oval(x, y, 3, 2, '#ff8e57')
      r(x - 5, y - 1, 2, 3, '#ffb659')
      r(x - 1, y - 1, 1, 3, '#fff2a3')
      r(x + 2, y, 1, 1, ink)
    }
    r(124, 35, 1, 17, '#fffff773')
  } else if (decor === 4) rabbitLamp(p)
  else if (decor === 5) cherryTree(p)
  else if (decor === 6) orrery(p)
  else {
    for (const [x, y] of [
      [132, 24],
      [147, 31],
    ]) {
      oval(x, y, 9, 9, ink)
      oval(x, y, 7, 7, '#383454')
      oval(x, y, 6, 6, ink)
      oval(x, y, 3, 3, x === 132 ? high : edge)
      r(x, y, 1, 1, ink)
      r(x - 5, y - 6, 3, 1, '#cac5dd')
      r(x - 7, y - 4, 2, 1, '#8982ab')
    }
    box(122, 43, 34, 13, '#47425c')
    for (const x of [129, 149]) {
      oval(x, 49, 5, 5, ink)
      oval(x, 49, 3, 3, '#716582')
      oval(x, 49, 1, 1, ink)
    }
    for (let i = 0; i < 4; i++)
      r(135 + i * 2, 52 - ((frame + i * 3) % 6), 1, 1 + ((frame + i * 3) % 6), edge)
  }
}

export function interior(p) {
  const { r, oval, box, ink, wall, wood, edge, shade, glow, layout, cloth, drape, high } = p
  r(0, 0, 160, 104, shade)
  r(4, 4, 152, 74, wall)
  oval(79, 38, 67, 36, glow + '75')
  for (let i = 0; i < 12; i++) r(6 + i * 13, 5, 1, 72, '#53244724')
  r(0, 0, 160, 8, '#20143248')
  r(0, 0, 160, 4, ink)
  r(0, 4, 160, 1, wood)
  r(0, 71, 160, 8, wood)
  r(0, 72, 160, 1, edge)
  r(0, 77, 160, 27, ink)
  for (let i = 0; i < 5; i++) {
    const y = 79 + i * 6
    r(0, y, 160, 5, wood)
    r(0, y, 160, 1, glow + '80')
    for (let j = 0; j < 3; j++) {
      const dx = (i * 27 + j * 55) % 160
      r(dx, y, 1, 5, shade)
      r(dx + 6, y + 2, 11, 1, '#ffe29921')
    }
  }
  for (const [rx, ry, c] of [
    [64, 12, ink],
    [62, 11, drape],
    [56, 9, high],
    [54, 8, cloth],
  ])
    oval(78, 92, rx, ry, c)
  for (let i = 0; i < 12; i++) r(50 + 5 * i, 100, 2, 1, edge)
  r(0, 101, 160, 3, '#2214334f')
  if (layout === 0) {
    windowView(p, 11, 16, 54, 41, 2)
    drapes(p, 6, 62, 62)
    landscape(p, 99, 19, 18, 16)
    lamp(p, 81, 18)
    fairyLights(p, 87, 157, 5, 8)
    oval(15, 87, 16, 3, '#24132c77')
    plant(p, 15, 86)
  } else if (layout === 1) {
    windowView(p, 39, 11, 75, 42, 3)
    drapes(p, 35, 82, 66)
    lamp(p, 19, 23)
    fairyLights(p, 34, 116, 4, 8)
    // The end of a low daybed and a folded throw.
    box(0, 57, 42, 28, wood)
    box(2, 55, 38, 10, '#ffd7ae')
    box(0, 61, 43, 17, cloth)
    for (let i = 0; i < 4; i++) r(5 + i * 10, 62, 2, 15, high)
    r(1, 68, 41, 2, high)
    box(2, 46, 15, 15, high)
    r(4, 47, 10, 1, edge)
    r(3, 58, 13, 2, cloth)
    r(13, 48, 3, 10, cloth)
    r(6, 50, 3, 2, edge)
    r(5, 52, 5, 2, edge)
    r(6, 54, 3, 2, edge)
    r(7, 52, 1, 2, '#ed9d50')
    r(1, 70, 41, 6, '#211b393d')
    vine(p, 29, 3, 27)
  } else {
    windowView(p, 0, 5, 108, 70, 4)
    drapes(p, 0, 112, 78)
    lamp(p, 69, 18)
    fairyLights(p, 0, 64, 3, 8)
    vine(p, 7, 3, 17)
    vine(p, 14, 3, 31)
    box(2, 72, 36, 14, ink)
    books(p, 5, 72, 5)
    r(4, 73, 33, 2, edge)
  }
  cabinet(p)
}
