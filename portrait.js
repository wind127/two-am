import { drawRoom } from './room-art.js'
import { drawSky } from './sky.js'
import { drawWeather } from './weather.js'

// Friendly nicknames for the last seven calendar dates. No content analysis,
// comparison to other residents or long-lived profile is involved.
export function personality({ days, sent, received, replies, replied = replies, stars }) {
  if (replied > 0)
    return {
      title: '晚安回信员',
      desc: '海上有去信，也有你的回音。',
      reason: '你给收到的漂流瓶写过回信。',
      accent: '#91efda',
    }
  if (stars > 0)
    return {
      title: '星光收藏家',
      desc: '寄出一封信，收下一颗星。',
      reason: '有人给你的漂流瓶送了星星。',
      accent: '#ffdc86',
    }
  if (sent > 0)
    return {
      title: '深海投信人',
      desc: '把没说完的半句话交给海。',
      reason: '你放出过漂流瓶。',
      accent: '#97e7ff',
    }
  if (days >= 4)
    return {
      title: '月光收藏家',
      desc: '月亮每晚都来，你也常在。',
      reason: '最近七天里，你至少有四天来过公寓。',
      accent: '#ffdb8d',
    }
  if (received > 0)
    return {
      title: '潮汐听众',
      desc: '潮水捎来一句问候。',
      reason: '有漂流瓶来到你的窗边。',
      accent: '#bcbcff',
    }
  if (days >= 2)
    return {
      title: '窗边旅人',
      desc: '留一扇窗，给路过的晚风。',
      reason: '最近七天里，你在不同的日子来过公寓。',
      accent: '#ffb4bf',
    }
  return {
    title: '夜色漫游者',
    desc: '慢慢来，整条街的灯都在。',
    reason: '最近七天的到访记录还不到两天。',
    accent: '#ffd49a',
  }
}

const ink = '#161433'
const cream = '#fff1d0'
const gold = '#ffcd78'
const scale = 4

function period(endDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) throw new Error('报告缺少有效的截止日')
  const end = new Date(endDate + 'T00:00:00Z')
  if (!Number.isFinite(end.getTime()) || end.toISOString().slice(0, 10) !== endDate)
    throw new Error('报告日期无效')
  const start = new Date(end.getTime() - 6 * 86400000)
  const stamp = (date) => date.toISOString().slice(0, 10).replaceAll('-', '.')
  return stamp(start) + ' – ' + stamp(end).slice(start.getUTCFullYear() === end.getUTCFullYear() ? 5 : 0)
}

// Render the room from a strict allowlist. In particular, don't let a future
// change to the room painter bring a name, message or room number onto the card.
function decoration({ theme, layout, activity, pet, decor, avatar, weather }) {
  return { theme, layout, activity, pet, decor, avatar, weather, lit: true }
}

export async function portrait(stats, room) {
  const range = period(stats.endDate ?? stats.to)
  const cells = [
    ['到访', stats.days],
    ['投瓶', stats.sent],
    ['收信', stats.received],
    ['回信', stats.replied ?? stats.replies],
    ['获星', stats.stars],
  ]
  if (stats.days > 7 || cells.some(([, n]) => !Number.isSafeInteger(n) || n < 0))
    throw new Error('近七日数据不完整，请稍后再试')
  const { title, desc, accent } = personality(stats)
  const canvas = document.createElement('canvas')
  canvas.width = 240 * scale
  canvas.height = 320 * scale
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  ctx.imageSmoothingEnabled = false
  await document.fonts?.load('16px Pixel', title + desc + '夜猫公寓').catch(() => {})

  function rect(x, y, w, h, color) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function text(str, x, y, size, color, limit) {
    ctx.font = size + 'px Pixel, "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(str, x, y, limit)
  }
  function sparkle(x, y, color) {
    rect(x - 3, y, 7, 1, color)
    rect(x, y - 3, 1, 7, color)
    rect(x - 1, y - 1, 3, 3, color)
    rect(x, y, 1, 1, '#ffffff')
  }
  drawSky(ctx, 240, 320, 0, { x: 210, y: 43, radius: 11 })
  drawWeather(ctx, 240, 320, room.weather, 0)
  for (const dir of [-1, 1]) {
    const x = 120 + dir * 49
    sparkle(x, 17, accent)
    rect(dir < 0 ? x - 24 : x + 6, 17, 18, 1, '#afa6de80')
  }
  text('单人试住 · 示例', 120, 18, 12, accent, 82)
  text(title, 120, 49, 26, '#844769', 154)
  text(title, 120, 46, 26, cream, 154)
  text(desc, 120, 69, 12, ink, 211)
  text(desc, 120, 68, 12, '#f6efff', 211)

  // A backlit miniature rooftop, with one light on its string for each day.
  rect(32, 87, 176, 111, ink)
  rect(34, 88, 172, 105, '#59518b')
  rect(38, 90, 164, 106, ink)
  rect(29, 83, 182, 7, ink)
  rect(31, 84, 178, 3, '#9285bb')
  rect(32, 85, 176, 2, '#62598f')
  for (let i = 0; i < 7; i++) {
    const x = 60 + i * 20
    const color = i < stats.days ? gold : '#736f9b'
    rect(x - 2, 82, 5, 6, ink)
    rect(x - 1, 83, 3, 4, color)
    if (i < stats.days) {
      rect(x, 84, 1, 2, '#fffbe8')
      rect(x - 4, 81, 9, 8, '#ffd38225')
    }
  }
  ctx.save()
  ctx.translate(40, 92)
  drawRoom(ctx, decoration(room), 0)
  ctx.restore()
  rect(30, 196, 180, 4, ink)
  rect(31, 197, 178, 1, accent)
  sparkle(26, 114, accent)
  sparkle(219, 178, gold)
  sparkle(19, 189, '#c7cbff')

  // A perforated stub carries only aggregate counts and the date range.
  const paper = '#ffedcc'
  rect(26, 205, 188, 72, ink)
  rect(28, 206, 184, 68, '#cf836b')
  rect(28, 206, 184, 65, paper)
  for (const x of [27, 210]) {
    rect(x, 226, 3, 7, ink)
    rect(x - 2, 228, 7, 3, ink)
  }
  for (let x = 36; x < 206; x += 6) rect(x, 229, 3, 1, '#cf9f88')
  text('近七日', 62, 218, 11, '#814552', 44)
  text(range, 145, 218, 11, '#724356', 113)
  cells.forEach(([label, n], i) => {
    const x = 50 + 35 * i
    text(String(n) + (i === 0 ? '天' : ''), x, 243, 16, ink, 32)
    text(label, x, 260, 11, '#663e54', 32)
    if (i) rect(x - 18, 240, 1, 21, '#e7bf9f')
  })

  rect(0, 278, 240, 42, '#111431b8')
  text('夜 猫 公 寓', 120, 289, 12, accent, 90)
  text('凌晨两点，还有谁没睡？', 120, 306, 11, '#f3eaff', 184)
  return canvas
}
