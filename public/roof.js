export function drawRoof(ctx) {
  // The width is shared with the postcard. The cat sits on the front coping.
  const r = (x, y, w, h, c) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  const ink = '#11112d',
    wall = '#373563',
    edge = '#8279af',
    dark = '#22214a',
    copper = '#d58ca8'
  for (let x = 12; x <= 524; x += 16) r(x, 26, 2, 15, dark)
  r(12, 24, 514, 3, ink)
  r(12, 24, 514, 1, edge)
  r(12, 32, 514, 1, wall)
  function box(x, y, w, h, c) {
    r(x, y, w, h, ink)
    r(x + 1, y + 1, w - 2, h - 2, c)
    r(x + 1, y + 1, w - 2, 1, edge)
    r(x + 1, y + 2, 1, h - 3, '#65578c')
    r(x + w - 5, y + 2, 4, h - 3, dark)
  }
  box(52, 14, 49, 27, wall)
  box(49, 12, 55, 5, '#5d5283')
  box(66, 20, 19, 21, dark)
  r(79, 30, 2, 1, copper)
  r(70, 22, 8, 3, '#e4967f')
  box(94, 31, 17, 11, wall)
  box(42, 29, 14, 12, wall)
  for (let i = 0; i < 3; i++) r(97, 34 + i * 2, 7, 1, ink)
  r(78, 2, 2, 11, ink)
  r(79, 3, 1, 10, wall)
  r(71, 4, 14, 1, ink)
  r(74, 7, 8, 1, ink)
  for (let i = 0; i < 3; i++) r(72 + i * 6, 2, 1, 5, dark)
  // Water tank, pipes and a red aviation light.
  r(482, 5, 2, 34, dark)
  r(479, 9, 8, 1, ink)
  r(477, 13, 12, 1, ink)
  r(482, 3, 2, 3, '#ff9191')
  r(481, 2, 4, 5, '#ff707033')
  for (let x = 446; x <= 466; x += 10) r(x, 29, 3, 13, ink)
  box(441, 13, 33, 20, wall)
  r(446, 10, 23, 3, ink)
  r(449, 9, 17, 2, ink)
  for (const y of [17, 26]) {
    r(440, y, 35, 2, ink)
    r(441, y, 33, 1, '#615688')
  }
  r(449, 14, 2, 17, '#9186b644')
  box(473, 32, 17, 9, wall)
  // Small flowering planters.
  for (const x of [21, 113, 403, 496]) {
    box(x, 36, 15, 6, '#a26374')
    for (let i = 0; i < 8; i++) {
      const h = 2 + ((i * 23 + x) % 8)
      r(x + 2 * i, 36 - h, 2, h, dark)
      r(x + 2 * i, 35 - h, 2, 2, i % 3 ? '#42717b' : '#7cac96')
    }
  }
  for (const x of [134, 222, 310, 398]) r(x, 21, 2, 20, dark)
  for (let x = 0; x <= 264; x++) {
    const y = 23 + Math.round(8 * Math.sin((Math.PI * (x % 88)) / 88))
    r(x + 134, y, 1, 1, ink)
    if (x % 11 === 5) {
      r(x + 134, y, 1, 2, ink)
      r(x + 132, y + 1, 5, 5, '#ffb84428')
      r(x + 133, y + 2, 3, 2, x % 3 ? '#ffb565' : '#f88ba5')
      r(x + 134, y + 2, 1, 2, '#fffad5')
    }
  }
  // Roof slab.
  r(0, 39, 536, 6, ink)
  r(2, 38, 532, 2, edge)
  r(2, 40, 532, 2, '#554b80')
  for (let i = 2; i < 535; i += 19) r(i, 39, 1, 3, wall)
  // Black cat on the parapet, head turned toward the viewer.
  const x = 369
  r(x - 9, 36, 11, 3, ink)
  r(x - 10, 33, 2, 4, ink)
  r(x - 9, 32, 2, 2, ink)
  r(x, 30, 10, 9, ink)
  r(x + 2, 28, 6, 3, ink)
  r(x - 1, 23, 12, 8, ink)
  for (let i = 0; i < 4; i++) {
    r(x - 1, 20 + i, 1 + i, 1, ink)
    r(x + 10 - i, 20 + i, i + 1, 1, ink)
  }
  r(x + 1, 26, 2, 2, '#ffdd86')
  r(x + 7, 26, 2, 2, '#ffdd86')
  r(x + 3, 32, 4, 2, '#afa3e8')
  r(x + 5, 34, 1, 1, '#ffd393')
  r(x + 1, 38, 2, 1, edge)
  r(x + 7, 38, 2, 1, edge)
}
