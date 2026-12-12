// Skin and wardrobe are independent of the wall palette.
const wardrobe = [
  // hair, reflected light, highlights, sweatshirt, fabric shadow
  ['#36304d', '#61405b', '#b26a67', '#ffbc51', '#bd583f'],
  ['#743543', '#af4b4d', '#f18858', '#f97d69', '#933b55'],
  ['#cc7541', '#f8ac53', '#ffe98c', '#71d2c7', '#33697c'],
  ['#232441', '#303963', '#6267a2', '#ba9def', '#67569b'],
]

function head(p, x, y) {
  const { r, oval, ink, avatar, activity, frame } = p
  const [hair, lit, shine] = wardrobe[avatar]
  if (avatar === 1) {
    oval(x + 8, y - 3, 7, 6, ink)
    oval(x + 8, y - 3, 6, 5, hair)
    oval(x + 7, y - 5, 4, 2, lit)
    r(x + 5, y - 7, 5, 1, shine)
    r(x + 1, y, 11, 2, '#efae49')
  }
  if (avatar === 3) {
    oval(x + 9, y + 26, 7, 14, ink)
    oval(x + 9, y + 25, 6, 13, hair)
    r(x + 13, y + 24, 1, 11, lit)
  }
  oval(x, y + 14, 16, 15, ink)
  oval(x, y + 13, 15, 13, hair)
  oval(x - 2, y + 11, 13, 11, lit)
  oval(x + 2, y + 14, 13, 12, hair)
  if (avatar === 2) {
    for (let i = 0; i < 4; i++) {
      oval(x - 9 + i * 6, y + 3 + (i % 2) * 2, 5, 5, ink)
      oval(x - 9 + i * 6, y + 4 + (i % 2) * 2, 4, 5, lit)
    }
  }
  // Soft square cheeks, warm rim and shaded fringe.
  oval(x - 2, y + 19, 13, 11, ink)
  oval(x - 2, y + 19, 12, 10, '#f79070')
  oval(x - 3, y + 20, 11, 8, '#ffd29a')
  oval(x - 5, y + 21, 9, 6, '#ffe3ad')
  const bang = [
    [-13, 13, 3],
    [-10, 10, 3],
    [-5, 9, 4],
    [0, 10, 4],
    [5, 11, 5],
    [10, 14, 4],
    [13, 19, 3],
  ]
  for (const [dx, dy, size] of bang) {
    oval(x + dx, y + dy, size, size, ink)
    oval(x + dx, y + dy - 2, size, size + 1, hair)
  }
  oval(x + 1, y + 9, 10, 4, hair)
  r(x + 9, y + 3, 3, 1, lit)
  r(x + 11, y + 4, 2, 2, lit)
  for (const dx of [-11, -7, 1]) r(x + dx, y + 6 + (dx === 1 ? 0 : 1), 4, 2, lit)
  r(x - 8, y + 2, 8, 1, shine)
  r(x - 11, y + 3, 4, 1, shine)
  r(x - 13, y + 5, 2, 2, shine)
  r(x + 11, y + 8, 2, 3, lit)
  r(x - 16, y + 10, 1, 6, shine)
  r(x - 15, y + 8, 1, 3, shine)
  r(x - 14, y + 7, 2, 1, shine)
  r(x - 12, y + 8, 4, 1, shine)
  r(x - 7, y + 7, 1, 2, shine)
  r(x - 10, y + 9, 1, 1, shine)
  r(x - 3, y + 7, 2, 1, lit)
  if (avatar === 1 || avatar === 3) {
    r(x + 6, y + 10, 5, 1, '#ffd85e')
    r(x + 7, y + 12, 4, 1, '#fff3ba')
  }
  oval(x + 10, y + 21, 3, 4, ink)
  oval(x + 10, y + 21, 2, 3, '#ffc090')
  r(x + 9, y + 21, 2, 1, '#dc7761')
  const blink = activity === 2 || frame === 10
  const eyeY = y + (activity === 4 ? 17 : activity === 1 ? 19 : 18)
  for (const dx of [-10, 0]) {
    if (blink) {
      r(x + dx, eyeY + 2, 4, 1, ink)
      r(x + dx - 1, eyeY + 1, 1, 1, ink)
    } else {
      r(x + dx, eyeY, 3, 5, ink)
      r(x + dx + 1, eyeY, 1, 1, '#fffce9')
      r(x + dx + 1, eyeY + 3, 1, 1, '#99514d')
    }
    r(x + dx + (dx < 0 ? -2 : 2), y + 23, 5, 2, '#fc957c')
  }
  r(x - 5, y + 25, 2, 1, '#a34a4f')
  if (activity === 2) r(x - 3, y + 24, 1, 1, '#a34a4f')
  if (avatar === 0 && activity !== 2) {
    // Round spectacles.
    for (const dx of [-9, 1]) {
      r(x + dx - 3, eyeY - 1, 7, 1, '#41283b')
      r(x + dx - 4, eyeY, 1, 5, '#41283b')
      r(x + dx + 4, eyeY, 1, 5, '#41283b')
      r(x + dx - 3, eyeY + 5, 7, 1, '#41283b')
      r(x + dx - 3, eyeY, 2, 1, '#fff8dd')
      r(x + dx - 3, eyeY + 1, 1, 1, '#fff8dd')
    }
    r(x - 5, eyeY + 1, 3, 1, '#41283b')
    r(x + 5, eyeY, 5, 1, '#41283b')
  }
  if (activity === 2) {
    oval(x - 15, y + 18, 3, 6, ink)
    oval(x - 15, y + 18, 2, 4, '#ec7775')
    r(x - 11, y - 1, 17, 2, ink)
    r(x - 10, y, 16, 1, '#eab2f6')
    for (let i = 0; i < 6; i++) {
      r(x + 5 + i, y + i * 2, 4, 4, ink)
      r(x + 6 + i, y + i * 2, 2, 3, '#d691f3')
    }
    oval(x + 12, y + 19, 7, 9, ink)
    oval(x + 12, y + 19, 6, 8, '#834b97')
    oval(x + 13, y + 18, 5, 7, '#ef96dc')
    oval(x + 13, y + 18, 3, 5, '#704874')
    r(x + 12, y + 15, 2, 6, '#ffe693')
    r(x + 10, y + 19, 3, 2, '#ffe693')
  }
}

function body(p, x, y) {
  const { oval, r, ink, avatar } = p
  const [, , , top, shadow] = wardrobe[avatar]
  oval(x, y + 38, 14, 13, ink)
  oval(x, y + 38, 13, 12, shadow)
  oval(x - 2, y + 37, 11, 10, top)
  oval(x, y + 29, 13, 5, ink)
  oval(x, y + 29, 12, 4, shadow)
  r(x - 10, y + 31, 19, 2, top)
  r(x - 7, y + 33, 1, 4, '#fff1bd')
  r(x - 3, y + 33, 1, 5, '#fff1bd')
  head(p, x, y)
}

function mug(p, x, base) {
  const { box, r, ink, frame, lit } = p
  box(x + 6, base - 7, 6, 6, '#d68465')
  box(x, base - 9, 9, 10, '#ffe1a3')
  r(x + 1, base - 8, 7, 1, ink)
  r(x + 6, base - 7, 2, 7, '#e69070')
  r(x + 2, base - 5, 3, 2, '#f37162')
  if (lit)
    for (let i = 0; i < 3; i++) {
      const dy = (i * 4 + frame) % 12
      r(x + 3 + Math.round(Math.sin(dy / 3 + frame / 2)), base - 13 - dy, 2, 3, '#fffbe2aa')
    }
}

function desk(p, x) {
  const { box, oval, r, lit, ink, wood, edge, frame, avatar } = p
  const [, , , top, shadow] = wardrobe[avatar]
  box(x + 3, 54, 19, 29, '#3a3859')
  r(x + 16, 57, 4, 22, '#514972')
  box(x - 10, 81, 32, 7, '#39395c')
  r(x + 4, 87, 4, 6, ink)
  r(x - 4, 92, 20, 2, ink)
  if (lit) {
    box(x - 11, 78, 10, 17, '#393252')
    box(x - 15, 90, 14, 6, '#edbc90')
    r(x - 14, 91, 4, 3, '#c94652')
    body(p, x, 35)
    const dy = frame % 3 === 0 ? 1 : 0
    oval(x + 6, 71, 5, 7, ink)
    oval(x + 6, 71, 4, 6, shadow)
    box(x - 10, 70 + dy, 21, 8, top)
    box(x - 16, 71 + dy, 8, 6, '#ffbc89')
    r(x - 8, 72 + dy, 2, 4, shadow)
    r(x - 9, 71 + dy, 17, 1, '#ffde9e')
    r(x + 7, 72 + dy, 2, 3, shadow)
  }
  // Table surface and squared legs.
  for (const dx of [-53, 10]) {
    box(x + dx, 79, 6, 17, wood)
    r(x + dx + 1, 81, 1, 13, edge)
  }
  box(x - 59, 76, 78, 7, wood)
  r(x - 58, 77, 76, 2, edge)
  r(x - 56, 79, 72, 1, '#ff9d65')
  r(x - 57, 77, 30, 1, '#ffeaba')
  r(x - 51, 80, 6, 1, '#502037')
  r(x - 45, 81, 8, 1, '#502037')
  r(x + 6, 80, 9, 1, '#502037')
  // Desktop display. Cool monitor light grazes the user's cheek.
  if (lit) oval(x - 35, 59, 25, 21, '#92faff1f')
  box(x - 39, 68, 6, 8, '#39375d')
  box(x - 45, 73, 18, 4, '#535179')
  box(x - 50, 46, 31, 25, '#45405f')
  r(x - 49, 47, 28, 1, '#a9868a')
  r(x - 48, 49, 27, 19, lit ? '#254169' : ink)
  if (lit) {
    r(x - 48, 49, 14, 17, '#55dff633')
    r(x - 48, 49, 27, 3, '#5bd8e7')
    for (let i = 0; i < 5; i++) {
      r(x - 46 + (i % 2) * 3, 54 + i * 3, 5, 1, '#79e9f2')
      r(x - 39 + (i % 2) * 3, 54 + i * 3, 6 + ((i * 7) % 9), 1, i % 2 ? '#fda3a2' : '#fce297')
    }
    if (frame % 3) r(x - 30, 65, 1, 2, '#fffad6')
    r(x - 16, 52, 1, 6, '#97f4f4')
    r(x - 17, 54, 1, 5, '#97f4f47f')
    r(x - 23, 69, 2, 1, '#8bffdf')
  }
  r(x - 28, 74, 19, 3, ink)
  for (let i = 0; i < 6; i++) r(x - 27 + i * 3, 74, 2, 1, '#a398be')
  mug(p, x - 63, 75)
}

function armchair(p, x) {
  const { oval, box, r, ink, cloth, high, drape } = p
  box(x - 27, 58, 55, 32, drape)
  box(x - 23, 53, 47, 23, cloth)
  r(x - 21, 54, 43, 2, high)
  r(x - 19, 56, 39, 1, '#fff2d237')
  for (const dx of [-20, 20]) {
    oval(x + dx, 61, 6, 8, ink)
    oval(x + dx, 61, 5, 7, cloth)
    oval(x + dx, 62, 4, 6, drape)
    r(x + dx - 3, 55, 6, 2, high)
    r(x + dx - 1, 59, 2, 2, high)
  }
  for (const dx of [-23, 19]) box(x + dx, 87, 6, 8, ink)
  box(x - 25, 77, 51, 15, drape)
  box(x - 24, 78, 49, 9, cloth)
  r(x - 22, 79, 45, 2, high)
  for (const dx of [-25, 25]) {
    oval(x + dx, 73, 7, 7, ink)
    oval(x + dx, 73, 6, 6, high)
    oval(x + dx, 73, 6, 5, ink)
    oval(x + dx, 73, 5, 4, cloth)
    box(x + dx - 6, 75, 13, 16, cloth)
    r(x + dx - 5, 73, 11, 4, cloth)
    r(x + dx - 4, 70, 9, 2, high)
    r(x + dx - 5, 74, 2, 12, high)
    r(x + dx + 3, 74, 3, 15, drape)
    r(x + dx - 4, 86, 8, 3, drape)
    r(x + dx - 3, 83, 7, 1, drape)
  }
}

function sideTable(p, x) {
  const { box, r, edge, wood } = p
  for (const dx of [1, 19]) box(x + dx, 79, 4, 14, wood)
  box(x - 2, 76, 28, 6, wood)
  r(x - 1, 77, 26, 1, edge)
  mug(p, x + 5, 75)
  box(x + 5, 85, 15, 5, '#fce2c2')
  r(x + 5, 85, 15, 1, '#a895f1')
}

function relax(p, x) {
  const { oval, r, box, ink, lit, activity, frame, avatar } = p
  const [, , , top, shadow] = wardrobe[avatar]
  const dancing = activity === 2
  const y = 34 + (dancing ? [0, 1, 2, 1][frame % 4] : 0)
  armchair(p, x)
  sideTable(p, x - 61)
  if (!lit) return
  body(p, x, y)
  // Tucked legs, socks and sleeves.
  for (const dx of [-12, 0]) {
    box(x + dx, 78, 12, 14, '#464267')
    box(x + dx - 2, 88, 13, 7, '#ffdda4')
    r(x + dx - 1, 90, 4, 3, '#e78670')
    r(x + dx + 2, 82, 7, 2, '#5c5c89')
    r(x + dx + 1, 87, 9, 1, '#c58687')
    r(x + dx + 3, 90, 2, 1, '#fff8ce')
    r(x + dx + 6, 90, 2, 1, '#fff8ce')
  }
  if (activity === 1) {
    for (const dir of [-1, 1]) {
      const sx = dir === 1 ? x - 2 : x - 17
      box(sx, 65, 16, 16, '#a73c43')
      r(sx + 1, 66, 14, 2, '#ffdb91')
      r(sx + 1, 68, 14, 10, '#e6574d')
      r(sx + 4, 71, 9, 2, '#ffc58a')
      r(sx + 4, 74, 6, 1, '#ffc58a')
      r(sx + 7, 78, 8, 1, '#ffc58a')
      oval(x - 2 + dir * 16, 73, 4, 6, ink)
      oval(x - 2 + dir * 16, 73, 3, 5, top)
      oval(x - 2 + dir * 14, 71, 2, 3, '#ffd092')
    }
    r(x - 3, 67, 2, 15, ink)
    r(x - 2, 69, 1, 11, '#ffa562')
  } else if (dancing) {
    for (const dx of [-16, 15]) {
      oval(x + dx, y + 37, 5, 8, ink)
      oval(x + dx, y + 37, 4, 7, shadow)
      oval(x + dx, y + 32, 4, 6, ink)
      oval(x + dx, y + 32, 3, 5, top)
      oval(x + dx, y + 26, 3, 3, '#ffd09d')
    }
    for (let i = 0; i < 2; i++) {
      const m = x - 28 + i * 50,
        n = y - 1 + i * 8 - Math.floor(((frame + i * 7) % 12) / 4)
      oval(m, n, 3, 2, '#fff6b5')
      r(m + 2, n - 9, 2, 9, '#fff6b5')
      r(m + 3, n - 9, 4, 3, '#fff6b5')
    }
  } else {
    for (const dx of [-11, 1]) {
      oval(x + dx, 77, 8, 9, ink)
      oval(x + dx, 77, 7, 8, '#49456b')
      r(x + dx - 4, 71, 7, 2, '#7b77a4')
    }
    oval(x + 7, 69, 5, 8, ink)
    oval(x + 7, 69, 4, 7, shadow)
    box(x - 11, 68, 23, 9, top)
    r(x - 9, 69, 18, 1, '#ffefa1')
    r(x - 8, 70, 2, 6, shadow)
    r(x + 8, 71, 2, 3, shadow)
    box(x - 15, 68, 7, 8, '#ffc599')
    r(x - 14, 72, 4, 1, '#e58c65')
  }
}

function easel(p, x) {
  const { r, box, oval, line, wood, edge, ink, lit, frame, avatar } = p
  const [, , , top] = wardrobe[avatar]
  // A tiny sunset study.
  for (const dx of [-53, -29]) box(x + dx, 65, 5, 29, wood)
  box(x - 42, 29, 5, 45, wood)
  box(x - 57, 35, 36, 37, '#fff1be')
  r(x - 54, 38, 30, 29, '#dd7287')
  r(x - 54, 46, 30, 14, '#f9a374')
  oval(x - 37, 49, 6, 6, '#ffe5a0')
  for (let i = 0; i < 30; i++) {
    const h = 11 - Math.abs((i % 19) - 8)
    r(x - 54 + i, 60 - h, 1, h, '#5b4777')
  }
  r(x - 54, 59, 30, 8, '#659aac')
  for (let i = 0; i < 3; i++) r(x - 37 - i * 2, 60 + i * 2, 6, 1, '#ffeab2')
  r(x - 60, 71, 42, 4, ink)
  r(x - 59, 72, 40, 1, edge)
  if (lit) {
    for (const dx of [-11, 2]) {
      box(x + dx, 77, 11, 18, '#383960')
      box(x + dx - 2, 89, 13, 6, '#ffdaa3')
      r(x + dx + 1, 86, 9, 2, '#584b79')
      r(x + dx - 1, 91, 4, 3, '#ed7f67')
    }
    body(p, x, 30)
    box(x - 17, 62, 21, 10, top)
    box(x - 20, 61, 8, 8, '#ffc696')
    r(x - 16, 63, 16, 1, '#ffe496')
    r(x - 14, 64, 2, 7, '#592c4766')
    r(x - 16, 70, 16, 1, '#592c4766')
    const dy = [0, 2, 4, 2][Math.floor(frame / 3)]
    line(x - 12, 68, x - 30, 52 + dy, ink)
    line(x - 12, 69, x - 30, 53 + dy, wood)
    oval(x - 30, 52 + dy, 2, 2, '#fff7e1')
    oval(x + 9, 74, 10, 5, ink)
    oval(x + 9, 74, 9, 4, '#ffd999')
    for (let i = 0; i < 4; i++)
      r(x + 2 + i * 4, 72 + (i % 2) * 2, 3, 3, ['#e0584b', '#ffa83e', '#247d6e', '#617ec1'][i])
  }
  box(x - 48, 84, 10, 10, '#fa9955')
  for (let i = 0; i < 3; i++) line(x - 46 + i * 3, 85, x - 50 + i * 7, 77, ink)
}

export function resident(p) {
  const x = p.layout === 2 ? 78 : 89
  p.oval(x - 6, 94, 40, 4, '#1c183b77')
  if (p.activity === 0) desk(p, x)
  else if (p.activity === 3) easel(p, x)
  else relax(p, x - 5)
}

export function companion(p) {
  const { r, box, oval, ink, pet, frame, lit } = p
  if (!pet) return
  const x = 137,
    y = 90
  const cat = pet === 1,
    rabbit = pet === 3
  const fur = cat ? '#f59045' : rabbit ? '#ffdfdc' : '#c36a43'
  oval(x, y + 7, 16, 3, '#1c163d94')
  if (!rabbit) {
    const dy = [0, 1, 3, 4, 2, 1][Math.floor(frame / 2)]
    oval(x + 12, y - 5 + dy, 4, 6, ink)
    oval(x + 12, y - 5 + dy, 3, 5, fur)
    r(x + 11, y - 9 + dy, 3, 3, '#ffe6b4')
    r(x + 10, y - 5 + dy, 5, 2, '#be684a')
  }
  oval(x + 3, y + 1, 10, 7, ink)
  oval(x + 3, y + 1, 9, 6, fur)
  oval(x + 4, y + 4, 6, 3, '#ffe8bc')
  if (cat) {
    r(x + 4, y - 5, 2, 5, '#b85947')
    r(x + 8, y - 4, 2, 4, '#b85947')
  }
  const hx = x - 5,
    hy = y - 3
  if (rabbit) {
    for (const dx of [-5, 1]) {
      box(hx + dx, hy - 15, 5, 12, fur)
      r(hx + dx + 2, hy - 13, 2, 7, '#ff9b92')
    }
    oval(x + 12, y, 3, 3, '#fff2e8')
  } else if (cat) {
    for (const dx of [-7, 2]) {
      const orient = dx < 0 ? 1 : -1
      const start = dx < 0 ? hx + dx : hx + dx + 5
      for (let i = 0; i < 6; i++) {
        r(start + (orient < 0 ? -i : 0), hy - 9 + i, 2 + i, 1, ink)
        if (i > 1) r(start + (orient < 0 ? -i : 2), hy - 9 + i, i, 1, fur)
      }
    }
  }
  oval(hx, hy, 8, 7, ink)
  oval(hx, hy, 7, 6, fur)
  if (pet === 2) {
    for (const dx of [-7, 7]) {
      oval(hx + dx, hy - 1, 3, 5, ink)
      oval(hx + dx, hy - 1, 2, 4, '#753743')
    }
  }
  oval(hx, hy + 2, 5, 3, '#fff0cf')
  if (cat) for (const dx of [-2, 1]) r(hx + dx, hy - 6, 2, 3, '#ad503d')
  for (const dx of [-4, 2]) {
    r(hx + dx, hy - 1, 2, lit && frame !== 8 ? 3 : 1, ink)
    r(hx + dx, hy + 8, 4, 2, '#fff2cc')
  }
  r(hx - 1, hy + 2, 2, 1, ink)
  if (pet === 2) r(hx - 1, hy + 3, 2, 2, '#dc6875')
}
