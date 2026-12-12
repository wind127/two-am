// An original pixel seascape. The only animation here is drawn by the
// visitor's action: sealing a letter sets the bottle a little farther out.
export function drawHarbour(canvas, far = false) {
  const c = canvas.getContext('2d')
  const box = (x, y, w, h, fill) => {
    c.fillStyle = fill
    c.fillRect(x, y, w, h)
  }
  const star = (x, y, s, color) => {
    box(x - s, y, 2 * s + 1, 1, color)
    box(x, y - s, 1, 2 * s + 1, color)
    box(x, y, 1, 1, '#fffbe3')
  }
  const sky = c.createLinearGradient(0, 0, 0, 55)
  sky.addColorStop(0, '#151341')
  sky.addColorStop(0.65, '#50539a')
  sky.addColorStop(1, '#f39b99')
  box(0, 0, 240, 56, sky)
  for (let i = 0; i < 32; i++) star((i * 637) % 232, 4 + ((i * 13) % 36), i % 7 === 0 ? 2 : 0, '#e8d7ff')
  const glow = c.createRadialGradient(183, 24, 2, 183, 24, 27)
  glow.addColorStop(0, '#ffbc78a0')
  glow.addColorStop(1, '#ffc26400')
  box(155, 0, 56, 52, glow)
  for (let i = -10; i <= 10; i++) {
    const width = Math.round(Math.sqrt(108 - i * i))
    box(183 - width, 24 + i, width * 2, 1, '#ffdf91')
  }
  for (let i = 0; i < 14; i++) {
    const x = (i * 58) % 240
    const y = 29 + ((i * 17) % 21)
    box(x, y, 7 + i, 1, '#fbaeb477')
    box(x + 5, y - 1, 7, 1, '#fbaeb477')
  }
  for (let x = 0; x < 240; x++) {
    const y = 54 - Math.max(0, Math.round(5 * Math.cos(x / 13) + 2 * Math.sin(x / 7) + 1))
    box(x, y, 1, 56 - y, '#55447a')
  }
  const waves = c.createLinearGradient(0, 55, 0, 94)
  waves.addColorStop(0, '#5e78b9')
  waves.addColorStop(0.32, '#3c5592')
  waves.addColorStop(1, '#16214a')
  box(0, 55, 240, 39, waves)
  for (let i = 0; i < 110; i++) {
    const x = (i * 41) % 238,
      y = 55 + ((i * 53) % 39)
    box(x, y, 2 + (i % 10), 1, i % 3 === 0 ? '#95b5df80' : '#1a275470')
  }
  for (let i = 0; i < 19; i++)
    box(176 - (i % 3) * 3 + ((i * 7) % 17), 55 + i * 2, 5 + (i % 9), 1, i % 3 ? '#ffc293aa' : '#ffe2c9')
  const dark = '#191d42'
  for (let x = 0; x < 74; x++) box(x, 45 + Math.floor(x / 7), 1, 16 - Math.floor(x / 7), dark)
  box(23, 23, 11, 25, dark)
  box(25, 24, 7, 21, '#f6bc99')
  box(25, 33, 7, 6, '#bc5068')
  box(20, 26, 17, 3, dark)
  box(22, 18, 13, 8, dark)
  box(24, 20, 9, 5, '#fff39a')
  box(23, 16, 11, 2, dark)
  box(26, 14, 5, 2, dark)
  box(28, 11, 1, 4, dark)
  for (let i = 0; i < 56; i++)
    box(
      33 + i,
      21 - Math.floor(i * 0.14),
      1,
      3 + Math.floor(i * 0.33),
      `rgba(255,216,149,${0.4 - i * 0.007})`
    )
  c.save()
  c.translate(far ? 134 : 108, far ? 64 : 74)
  if (far) c.scale(0.7, 0.7)
  box(-21, 1, 45, 3, '#131837aa')
  // Diagonal bottle painted row by row, with a rolled-up letter inside.
  const rows = [
    '                 cc',
    '                cccC',
    '               gCcC',
    '              gggG',
    '             aagG',
    '        aaaaaagG',
    '      aaHHHaggG',
    '    aaHHmmaaagG',
    '  aaHmmmYmmagG',
    ' aaHmmYYmmagG',
    ' aHmmYYmmagG',
    ' aHmmmmmagG',
    ' agammagGG',
    '  gaaaGG',
    '   gGG',
  ]
  const colors = {
    c: '#ffa363',
    C: '#bb6254',
    g: '#53aeab',
    G: '#2f6786',
    a: '#87efdc',
    H: '#edffff',
    m: '#ffedc8',
    Y: '#f29869',
  }
  for (const outline of [true, false])
    rows.forEach((row, y) =>
      [...row].forEach((v, x) => {
        if (colors[v])
          box(
            x - 10 - (outline ? 1 : 0),
            y - 13 - (outline ? 1 : 0),
            outline ? 4 : 2,
            outline ? 4 : 2,
            outline ? dark : colors[v]
          )
      })
    )
  star(-14, -10, 2, '#ffef99')
  star(14, -8, 1, '#f1f8ff')
  box(-18, 2, 11, 1, '#9de1ee')
  box(-10, 4, 24, 1, '#71aadd')
  c.restore()
  for (let x = 0; x < 42; x++) {
    const tall = 1 + Math.round(2 * Math.sin(x * 0.4) + x * 0.42)
    box(239 - x, 92 - tall, 1, tall + 2, dark)
    box(x, 80 + Math.floor(x * 0.33), 1, 20, dark)
  }
}
