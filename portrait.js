import { drawRoom } from './room-art.js'
import { drawSky } from './sky.js'
import { drawWeather } from './weather.js'
import { isEnglish, isSolo, locale, t } from './i18n.js'

// Friendly nicknames for the last seven calendar dates. No content analysis,
// comparison to other residents or long-lived profile is involved.
export function personality({ days, sent, received, replies, replied = replies, stars }) {
  if (replied > 0)
    return {
      title: t('晚安回信员', 'Midnight Pen Pal'),
      desc: t('海上有去信，也有你的回音。', 'Your reply sails back across the sea.'),
      reason: t('你给收到的漂流瓶写过回信。', 'You replied to a message in a bottle.'),
      accent: '#91efda',
    }
  if (stars > 0)
    return {
      title: t('星光收藏家', 'Star Collector'),
      desc: t('寄出一封信，收下一颗星。', 'A letter went out. A star came back.'),
      reason: t('有人给你的漂流瓶送了星星。', 'Someone gave your bottle a star.'),
      accent: '#ffdc86',
    }
  if (sent > 0)
    return {
      title: t('深海投信人', 'Ocean Messenger'),
      desc: t('把没说完的半句话交给海。', 'The sea carries your unspoken words.'),
      reason: t('你放出过漂流瓶。', 'You sent a message in a bottle.'),
      accent: '#97e7ff',
    }
  if (days >= 4)
    return {
      title: t('月光收藏家', 'Moon Collector'),
      desc: t('月亮每晚都来，你也常在。', 'The moon is a regular. So are you.'),
      reason: t('最近七天里，你至少有四天来过公寓。', 'You visited on at least four of the past seven days.'),
      accent: '#ffdb8d',
    }
  if (received > 0)
    return {
      title: t('潮汐听众', 'Tide Listener'),
      desc: t('潮水捎来一句问候。', 'The tide brought you a hello.'),
      reason: t('有漂流瓶来到你的窗边。', 'A message in a bottle reached your window.'),
      accent: '#bcbcff',
    }
  if (days >= 2)
    return {
      title: t('窗边旅人', 'Window Wanderer'),
      desc: t('留一扇窗，给路过的晚风。', 'An open window for the night breeze.'),
      reason: t('最近七天里，你在不同的日子来过公寓。', 'You visited on more than one day this past week.'),
      accent: '#ffb4bf',
    }
  return {
    title: t('夜色漫游者', 'Night Wanderer'),
    desc: t('慢慢来，整条街的灯都在。', 'Take your time. The lights are on.'),
    reason: t('最近七天的到访记录还不到两天。', 'You visited on fewer than two of the past seven days.'),
    accent: '#ffd49a',
  }
}

const ink = '#161433'
const cream = '#fff1d0'
const gold = '#ffcd78'
const scale = 4

function period(endDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) throw new Error(t('报告缺少有效的截止日', 'The report needs an end date.'))
  const end = new Date(endDate + 'T00:00:00Z')
  if (!Number.isFinite(end.getTime()) || end.toISOString().slice(0, 10) !== endDate)
    throw new Error(t('报告日期无效', 'Invalid report date.'))
  const start = new Date(end.getTime() - 6 * 86400000)
  if (isEnglish()) {
    const format = new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeZone: 'UTC' })
    return format.formatRange(start, end)
  }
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
    [t('到访', 'Days'), stats.days],
    [t('投瓶', 'Sent'), stats.sent],
    [t('收信', 'Inbox'), stats.received],
    [t('回信', 'Replies'), stats.replied ?? stats.replies],
    [t('获星', 'Stars'), stats.stars],
  ]
  if (stats.days > 7 || cells.some(([, n]) => !Number.isSafeInteger(n) || n < 0))
    throw new Error(t('近七日数据不完整，请稍后再试', 'Weekly data is incomplete. Please try again later.'))
  const { title, desc, accent } = personality(stats)
  const canvas = document.createElement('canvas')
  canvas.width = 240 * scale
  canvas.height = 320 * scale
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  ctx.imageSmoothingEnabled = false
  await document.fonts?.load('16px Pixel', title + desc + t('夜猫公寓', 'Two AM')).catch(() => {})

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
  const badge = isSolo() ? t('单人试住 · 示例', 'Solo Preview') : t('我的深夜人格', 'My Night Type')
  text(badge, 120, 18, 12, accent, 82)
  const titleSize = isEnglish() ? 19 : 26
  text(title, 120, 49, titleSize, '#844769', 154)
  text(title, 120, 46, titleSize, cream, 154)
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
  text(t('近七日', '7 days'), 62, 218, 11, '#814552', 44)
  text(range, 145, 218, 11, '#724356', 113)
  cells.forEach(([label, n], i) => {
    const x = 50 + 35 * i
    text(String(n) + (i === 0 ? t('天', '') : ''), x, 243, 16, ink, 32)
    text(label, x, 260, isEnglish() ? 10 : 11, '#663e54', 32)
    if (i) rect(x - 18, 240, 1, 21, '#e7bf9f')
  })

  rect(0, 278, 240, 42, '#111431b8')
  text(t('夜 猫 公 寓', 'T W O   A M'), 120, 289, 12, accent, 90)
  text(t('凌晨两点，还有谁没睡？', "Who's still awake?"), 120, 306, 11, '#f3eaff', 184)
  return canvas
}
