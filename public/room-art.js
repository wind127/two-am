// 160 × 104 hand-drawn pixel scenes. All positions are in source pixels.
// No DOM or external textures — the same renderer works in daily snapshots.
import { interior } from './room-interior.js'
import { resident, companion } from './room-resident.js'

const themes = [
  // shadow, wall, glow, wood, edge light, fabric, fabric highlight, curtains, sky
  ['#633343', '#ba5a41', '#ffaf52', '#904236', '#ffcd72', '#b7383f', '#ff855a', '#743a56', '#7762af'],
  ['#412862', '#793b98', '#ed83bd', '#673664', '#ffb992', '#703d97', '#fa8abc', '#5c367a', '#9563ca'],
  ['#253566', '#225e92', '#4dcbd0', '#3b4874', '#84e3dc', '#27598a', '#4ec5cb', '#214a75', '#5495cd'],
  ['#672f60', '#bc597b', '#ff8c9d', '#893e59', '#ffc798', '#984365', '#ff7994', '#7f3a66', '#a867bd'],
  ['#274358', '#298071', '#8fcd95', '#405359', '#b5ecc5', '#26737b', '#6fceab', '#245362', '#4c9ab1'],
  ['#282653', '#374098', '#8879ca', '#423769', '#c598ff', '#38448a', '#7c9cf7', '#303174', '#6375cd'],
]

function brush(ctx, room, frame) {
  const [shade, wall, glow, wood, edge, cloth, high, drape, sky] = themes[room.theme] || themes[0]
  const ink = '#211b39'
  let lastFill
  const r = (x, y, w, h, color) => {
    if (lastFill !== color) lastFill = ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  // Scanline ellipses avoid antialiasing even at 1×.
  function oval(x, y, rx, ry, color) {
    if (ry <= 0) return r(x - rx, y, rx * 2 + 1, 1, color)
    if (lastFill !== color) lastFill = ctx.fillStyle = color
    for (let dy = -ry; dy <= ry; dy++) {
      const w = Math.floor((rx + 0.5) * Math.sqrt(1 - (dy / (ry + 0.5)) ** 2))
      ctx.fillRect(x - w, y + dy, w * 2 + 1, 1)
    }
  }
  function box(x, y, w, h, c, rim = ink) {
    r(x + 1, y, w - 2, h, rim)
    r(x, y + 1, w, h - 2, rim)
    r(x + 1, y + 1, w - 2, h - 2, c)
  }
  function line(x, y, ex, ey, c) {
    const dx = ex - x,
      dy = ey - y,
      n = Math.max(Math.abs(dx), Math.abs(dy))
    for (let i = 0; i <= n; i++) r(x + Math.round((i * dx) / (n || 1)), y + Math.round((i * dy) / (n || 1)), 1, 1, c)
  }
  function sparkle(x, y, c) {
    r(x - 1, y, 3, 1, c)
    r(x, y - 1, 1, 3, c)
  }
  return { ...room, r, oval, box, line, sparkle, ink, shade, wall, glow, wood, edge, cloth, high, drape, sky, frame }
}

export function drawRoom(ctx, room, frame = 0) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, 160, 104)
  ctx.clip()
  if (room.layout === 1) {
    ctx.translate(160, 0)
    ctx.scale(-1, 1)
  }
  const p = brush(ctx, room, frame)
  interior(p)
  resident(p)
  companion(p)
  if (!p.lit) {
    p.r(0, 0, 160, 104, '#121738a3')
    p.r(0, 0, 160, 104, '#112c772b')
  } else {
    const lx = [81, 19, 69][p.layout]
    // Amber light spills over the foreground too. Nested bands retain the
    // intentional colour steps of the sprites on high-resolution exports.
    p.oval(lx, 24, 38, 30, '#ffb04413')
    p.oval(lx, 19, 23, 22, '#ffb72a10')
    for (let i = 0; i < 8; i++) {
      const x = lx - 32 + ((i * 13) % 79),
        y = 18 + ((i * 23 + 36 - Math.floor(frame / 3)) % 36)
      p.r(x, y, 1, 1, i % 3 ? '#ffdf9166' : '#fff6b98a')
    }
  }
  for (let i = 0; i < 5; i++) {
    const penumbra = ['#140d3973', '#140d3957', '#140d3938', '#140d3922', '#140d3911'][i]
    p.r(i * 4, 0, 4, 104, penumbra)
    p.r(156 - i * 4, 0, 4, 104, penumbra)
    p.r(0, 100 - i * 4, 160, 4, ['#140d3953', '#140d3938', '#140d3928', '#140d3918', '#140d3909'][i])
  }
  ctx.restore()
}
