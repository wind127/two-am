// A rooftop at dusk. All coordinates are low-resolution pixels.
export function drawPorch(canvas, section) {
  const c = canvas.getContext('2d')
  function r(x, y, w, h, color) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const ink = '#120f2a',
    brass = '#ed8857',
    light = '#ffdb81',
    rose = '#e06270'
  const radio = section === 'radio',
    post = section === 'echo'
  const sky = c.createLinearGradient(0, 0, 0, 78)
  sky.addColorStop(0, '#141439')
  sky.addColorStop(0.65, radio ? '#553c80' : '#373767')
  sky.addColorStop(1, post ? '#ef8b79' : '#ac6781')
  r(0, 0, 264, 80, sky)
  for (let i = 1; i <= 62; i++) {
    const x = (i * 89) % 264,
      y = (i * i * 23) % 57
    r(x, y, 1, 1, i % 3 ? '#9184c5' : '#fff3da')
    if (!(i % 13)) {
      r(x - 1, y, 3, 1, '#fbc795')
      r(x, y - 2, 1, 5, '#ffeda3')
    }
  }
  for (let i = -7; i <= 7; i++) {
    const w = Math.round(Math.sqrt(56 - i * i))
    r(224 - w, 15 + i, 2 * w, 1, '#fff3bc')
    if (i < 4) r(227 - w, 13 + i, 2 * w, 1, '#252047')
  }
  for (let z = 0; z < 2; z++) {
    for (let i = 0; i < 28; i++) {
      const x = i * 11 - z * 5,
        y = 27 + ((i * i * 11 + z * 17) % 23) + z * 17
      const wall = z ? '#1c183d' : '#393263'
      r(x, y, 10, 75 - y, wall)
      r(x + 6, y - 3, 2, 3, wall)
      for (let f = y + 3; f < 66; f += 5) {
        r(x + 2, f, 2, 2, (f + i) % 4 ? '#655393' : '#f8a779')
        if ((f + i) % 3) r(x + 6, f, 2, 2, z ? '#ea8873' : '#886295')
      }
    }
  }
  for (let i = 0; i < 7; i++) {
    r(i * 51 - 17, 46, 4, 25, ink)
    r(i * 51 - 17, 46, 1, 19, '#755780')
  }
  r(0, 45, 264, 3, ink)
  r(0, 45, 264, 1, '#86618d')
  r(0, 67, 264, 13, ink)
  r(0, 68, 264, 2, '#a5727c')
  r(0, 70, 264, 5, '#48365e')
  for (let i = 0; i < 12; i++) r(i * 24 + 3, 68, 1, 8, '#251d42')
  const glow = c.createRadialGradient(119, 43, 4, 119, 43, 57)
  glow.addColorStop(0, '#ffca64c4')
  glow.addColorStop(1, '#ff985000')
  r(48, 0, 147, 80, glow)
  r(90, 68, 83, 2, '#ffc57c')
  if (radio) {
    for (let i = 0; i < 29; i++) r(99 + i, 4 + i, 2, 1, '#d5cde9')
    r(101, 30, 6, 4, ink)
    r(109, 30, 6, 4, ink)
    r(85, 33, 57, 34, ink)
    r(87, 35, 53, 30, '#b54859')
    r(87, 35, 51, 27, '#fa875d')
    r(89, 36, 47, 2, '#ffc27a')
    r(91, 40, 25, 20, '#3a243c')
    for (let i = 0; i < 7; i++) r(93 + i * 3, 42, 1, 16, '#b06358')
    r(119, 40, 15, 7, ink)
    r(120, 41, 13, 5, light)
    r(129, 40, 1, 7, rose)
    for (const x of [119, 128]) {
      r(x, 51, 7, 8, '#602336')
      r(x, 51, 7, 6, '#ffe7ad')
      r(x + 3, 51, 1, 3, '#793349')
    }
    for (let i = 0; i < 7; i++) {
      const h = [3, 6, 4, 9, 6, 2, 5][i]
      r(61 + i * 3, 41 - h, 1, h * 2, '#92ffd4')
    }
  } else if (post) {
    r(100, 33, 35, 34, ink)
    r(103, 35, 29, 28, rose)
    r(97, 32, 41, 6, ink)
    r(99, 33, 37, 3, '#ff9281')
    r(106, 41, 23, 4, ink)
    r(106, 46, 23, 1, '#ff9e7d')
    r(111, 51, 13, 7, '#fbd899')
    for (let i = 0; i < 3; i++) r(106 + i * 3, 16 - i * 2, 23, 14, '#fbdfb2')
    for (let i = 0; i <= 10; i++) r(112 + i * 2, 12 + Math.min(i, 10 - i), 3, 2, '#d28869')
    r(120, 17, 6, 4, rose)
  } else {
    r(78, 5, 6, 62, ink)
    r(80, 6, 2, 61, '#614261')
    r(75, 6, 52, 4, ink)
    r(75, 6, 52, 1, '#af6574')
    for (let i = 0; i < 15; i++) r(83 + i, 24 - i, 3, 3, ink)
    r(115, 7, 2, 13, ink)
    r(110, 17, 12, 4, ink)
    r(105, 20, 22, 4, '#9e3647')
    r(102, 24, 28, 15, rose)
    r(104, 39, 24, 4, brass)
    r(106, 43, 20, 3, ink)
    for (let i = 0; i < 5; i++) r(105 + i * 5, 24, 3, 16, light)
    r(110, 27, 12, 10, '#ffefac')
    r(114, 46, 4, 9, brass)
    r(113, 50, 6, 5, rose)
  }
  // A calico cat waiting on the parapet.
  r(151, 54, 20, 13, ink)
  r(171, 64, 9, 3, ink)
  r(179, 58, 4, 8, ink)
  r(155, 53, 15, 12, '#f5b575')
  r(152, 54, 8, 12, '#ffeabd')
  for (const x of [146, 159]) {
    r(x, 36, 6, 11, ink)
    r(x + 2, 39, 3, 6, '#ff9977')
  }
  r(145, 43, 21, 13, ink)
  r(147, 44, 17, 10, '#ffe9b1')
  r(157, 44, 7, 5, '#df7d4e')
  r(148, 47, 2, 3, ink)
  r(155, 47, 2, 3, ink)
  r(151, 51, 2, 1, '#a54344')
  r(149, 55, 13, 2, '#be384b')
  r(152, 57, 3, 3, light)
  r(149, 65, 6, 2, '#fff0c5')
}
