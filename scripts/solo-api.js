// Single-tab preview. All state belongs to this module instance and disappears on reload.
// Keep these browser-safe imports relative to public/ when copying into the static build.
import { seeds } from '../public/seeds.js'
import { canPlace } from '../public/rewards.js'

const DAY = 86400000
const ZONE = 8 * 3600000
const SELF = 21
const moods = ['miss', 'work', 'linger', 'quiet', 'hope', 'rest']
const weather = ['clear', 'rain', 'meteor', 'snow', 'storm']
const names = { room: '房间', note: '便签', bottle: '漂流瓶', lamp: '留灯', radio: '电台' }
const visitors = [
  {
    ...seeds[2],
    id: 19,
    name: '示例·阿屿',
    message: '演示邻居。月亮升起来了，我还想再画一会儿。',
    demo: false,
    fictional: true,
    lit: true,
    decor: 4,
  },
  {
    ...seeds[7],
    id: 20,
    name: '示例·灯灯',
    message: '演示邻居。明天想去坐海边的第一班车。',
    demo: false,
    fictional: true,
    lit: true,
    decor: 5,
  },
]
// A separate copy avoids mutating the shared samples across fresh sessions.
const rooms = [...seeds, ...visitors].map((room) => ({ ...room }))
const visits = new Set(),
  pictures = new Map(),
  blocks = new Map(),
  hidden = new Set()
const notes = [],
  bottles = [],
  future = [],
  picked = new Set()
let offset = 0,
  own = null,
  mood = null,
  lastPhoto = null,
  sequence = 0
const now = () => Date.now() + offset * DAY
const date = (ms) => new Date(ms + ZONE).toISOString().slice(0, 10)
const visible = (id) => !blocks.has(id) && !hidden.has('room/' + id)
const present = (kind, id) => !hidden.has(kind + '/' + id)
const allowed = (letter) => present('bottle', letter.id) && visible(letter.peer)
const allowedNote = (note) => present('note', note.id) && visible(note.author) && visible(note.room)
const ok = () => ({ ok: true })
const growth = () => (own ? { days: visits.size, lastDay: [...visits].at(-1) } : null)
function check(valid, message = '试住操作无效') {
  if (!valid) throw new Error(message)
}
function clean(value, max, empty = false, multiline = false) {
  check(typeof value === 'string')
  const text = value.trim().replace(/\r\n?/g, '\n').replace(/\t/g, ' ')
  check(
    (empty || /[^\s\p{Cf}]/u.test(text)) && [...text].length <= max,
    '请检查文字长度，最多 ' + max + ' 字'
  )
  return multiline ? text : text.replace(/\n+/g, ' ')
}
function sky(ms) {
  const step = 3 * 3600000,
    slot = Math.floor((ms + ZONE) / step)
  return {
    weather: weather[slot % weather.length],
    nextWeather: weather[(slot + 1) % weather.length],
    changesAt: (slot + 1) * step - ZONE,
  }
}
function scene(source) {
  const shown = source.filter((r) => visible(r.id))
  return { rooms: shown, online: shown.filter((r) => r.lit && !r.demo).length }
}
function room(id) {
  const found = rooms.find((r) => r.id === id)
  check(found && visible(id), '这扇窗暂时无法访问')
  return found
}
function addNote(room, author, name, text, createdAt) {
  const id = ++sequence
  notes.unshift({ id, room, author, name, text, createdAt })
  if (room === SELF && author !== SELF) echo('note', id, author, createdAt)
  return { id }
}
addNote(19, 20, visitors[1].name, '示例便签 · 好喜欢你窗台上的兔子。', now())
addNote(20, 19, visitors[0].name, '示例便签 · 记得给明天留一点时间。', now())

function received(peer, text, createdAt) {
  const id = ++sequence
  echo('bottle', id, peer, createdAt)
  bottles.unshift({
    id,
    peer,
    text: '【示例来信】' + text,
    createdAt,
    incoming: true,
    unread: true,
    reply: null,
    starred: false,
    delivered: true,
  })
  return { id }
}
function saveRoom(data, time) {
  const profile = { name: clean(data.name, 12), message: clean(data.message ?? '', 48, true) }
  const limits = { theme: 5, layout: 2, avatar: 3, activity: 4, pet: 3, decor: 6, music: 3 }
  for (const [key, max] of Object.entries(limits)) {
    const value = data[key] ?? own?.[key] ?? 0
    check(Number.isInteger(value) && value >= 0 && value <= max)
    profile[key] = value
  }
  check(canPlace(profile.decor, visits.size), '这件陈设还没解锁')
  if (own) Object.assign(own, profile)
  else {
    own = { ...profile, id: SELF, demo: false, lit: true, knocks: 0 }
    rooms.push(own)
    visits.add(date(time))
    const neighbor = visitors.find((r) => visible(r.id))
    if (neighbor) {
      received(neighbor.id, '今晚的云像一封没封口的信。你那里能看见月亮吗？', time)
      addNote(SELF, neighbor.id, neighbor.name, '示例便签 · 欢迎搬到七楼。', time)
    }
  }
  return { id: SELF }
}

export function dayOffset() {
  return offset
}
export function advanceDay() {
  const time = now()
  // The preview has no background scheduler. A day step crosses exactly one 02:00.
  let capturedAt = Date.parse(date(time) + 'T02:00:00+08:00')
  if (capturedAt <= time) capturedAt += DAY
  lastPhoto = date(capturedAt)
  pictures.set(lastPhoto, {
    rooms: rooms.map((r) => ({ ...r })),
    weather: sky(capturedAt).weather,
    date: lastPhoto,
    capturedAt,
  })
  offset++
  mood = null
  if (own) visits.add(date(time + DAY))
  return offset
}

// These small fictional exchanges exist only in the walkthrough. The production
// server never imports the adapter. Every returned note and poster is labelled.
const nights = new Map()
const echoes = []
const broadcasts = [
  ['最近一次抬头看天，是什么时候？', '下班时，晚霞挂在高架桥上。', '雨刚停，河面上有两个月亮。'],
  ['今天遇见了什么小小的好事？', '楼下的小猫愿意让我摸摸头了。', '巷口的桂花开了。'],
  ['如果现在有一班夜车，你想去哪儿？', '去山顶等一场日出。', '去海边，看渡轮回港。'],
  ['哪种声音让你觉得安心？', '窗台上很轻很轻的雨声。', '洗衣机停止后，屋里传来的呼噜声。'],
]
const nightOf = (time) => date(time - 6 * 3_600_000)
function echo(kind, target, peer, createdAt) {
  echoes.unshift({ id: ++sequence, peer, kind, target, createdAt, read: false })
}
function inbox() {
  return echoes.filter((e) => {
    if (!visible(e.peer)) return false
    if (e.kind === 'note') return notes.some((n) => n.id === e.target && allowedNote(n))
    if (e.kind === 'lamp' || e.kind === 'radio') return true
    return present('bottle', e.target)
  }).sort((a, b) => Number(a.read) - Number(b.read))
}

function porch(path, data, time, expected) {
  const night = nightOf(time)
  const index = Math.floor(Date.parse(night) / DAY) % broadcasts.length
  const [topic, ...answers] = broadcasts[index]
  const empty = { night, topic, mine: { lamp: null, radio: null }, lamp: null, radio: null, echoes: [], unread: 0 }
  if (path === 'porch' && expected === null) return empty
  check(own && String(expected) === String(SELF), '请先点亮自己的房间')
  if (!nights.has(night)) {
    nights.set(night, {
      mine: empty.mine,
      picks: { lamp: null, radio: null },
      // Both neighbors can appear on the radio, but the visitor can pick only one lamp.
      pool: visitors.flatMap(({ id: peer }, i) => ['lamp', 'radio'].map((kind) => ({
        id: ++sequence, peer, kind, thanked: false,
        text: kind === 'radio' ? '【示例投稿】' + answers[i] :
          '【示例留灯】' + (i ? '楼梯口留了灯，慢慢上楼。' : '晚归的人，给你留了窗边的位置。'),
      }))),
    })
  }
  const { mine, picks, pool } = nights.get(night)
  const allowed = (post) => post && visible(post.peer) && present(post.kind, post.id)
  const shown = (post) => allowed(post)
    ? { id: post.id, text: post.text, thanked: post.thanked } : null
  if (path !== 'porch') {
    check(data.night === night, '早上六点已换夜，请重新打开')
    const { kind } = data
    if (path === 'porch/read') {
      check(Array.isArray(data.ids) && data.ids.length <= 50)
      for (const item of inbox()) if (data.ids.includes(item.id)) item.read = true
    } else {
      check(kind === 'lamp' || kind === 'radio')
      if (path === 'porch/post') {
        const text = clean(data.text, 80)
        check(!mine[kind] || mine[kind].text === text, '这一晚已经写过了')
        if (!mine[kind]) {
          mine[kind] = { id: ++sequence, text }
          const neighbor = visitors.find((r) => visible(r.id))
          if (neighbor) echo(kind, mine[kind].id, neighbor.id, time)
        }
      } else if (path === 'porch/pick') {
        if (kind === 'radio' || !picks.lamp) {
          const choices = pool.filter((p) => p.kind === kind && allowed(p))
          picks[kind] = choices.find((p) => p !== picks[kind]) || choices[0] || null
        }
      } else {
        const post = pool.find((p) => p.kind === kind && p.id === data.id && p.opened)
        check(allowed(post), '找不到这段示例文字')
        post.thanked = true
      }
    }
  }
  for (const p of Object.values(picks)) if (p) p.opened = true
  const messages = inbox()
  return {
    night, topic, mine, lamp: shown(picks.lamp), radio: shown(picks.radio),
    echoes: messages.slice(0, 50).map(({ id, kind, createdAt, read }) => ({ id, kind, createdAt, read })),
    unread: messages.filter((e) => !e.read).length,
  }
}

function observation(requested, time) {
  const latest = date(time - 2 * 3_600_000)
  const stamp = requested || latest
  if (stamp !== latest && !pictures.has(stamp)) return { report: null }
  // Independent fixture, never derived from a room, a message or a real visitor.
  const counts = [4, 3, 3, 2, 2, 1]
  const start = Math.floor(Date.parse(stamp) / DAY) % counts.length
  return { report: {
    date: stamp, demo: true, online: 18, counts: [...counts.slice(start), ...counts.slice(0, start)],
  } }
}

function moodMap(time) {
  const mine = mood?.day === date(time) ? mood.key : null
  const categories = new Map([
    [19, 'miss'],
    [20, 'hope'],
    [SELF, mine],
  ])
  return {
    mine,
    groups: moods.map((key) => ({
      key,
      ids: rooms.filter((r) => r.lit && visible(r.id) && categories.get(r.id) === key).map((r) => r.id),
    })),
  }
}

function portrait(time) {
  const from = date(time - 6 * DAY),
    to = date(time)
  const active = bottles.filter((b) => allowed(b) && date(b.createdAt) >= from && b.createdAt <= time)
  const sent = active.filter((b) => !b.incoming),
    inbox = active.filter((b) => b.incoming)
  return {
    from,
    to,
    days: [...visits].filter((d) => d >= from && d <= to).length,
    sent: sent.length,
    received: inbox.length,
    replies: inbox.filter((b) => b.reply).length,
    answered: sent.filter((b) => b.reply).length,
    stars: sent.filter((b) => b.starred).length,
  }
}

function letters(method, path, data, time) {
  const day = date(time)
  if (method === 'GET') {
    return {
      letters: future
        .map(({ id, createdAt, opensAt, days, read }) => ({
          id,
          createdAt,
          opensAt,
          days,
          read,
          ready: time >= opensAt,
        }))
        .sort((a, b) => Number(a.read) - Number(b.read) || a.opensAt - b.opensAt),
    }
  }
  if (path === 'future/open') {
    const letter = future.find((l) => l.id === data.id)
    check(letter, '没有这封信')
    check(letter.opensAt <= time, '还没到拆信时间，试试推进一天')
    letter.read = true
    const { id, createdAt, opensAt, text } = letter
    return { id, createdAt, opensAt, text }
  }
  const { days, clientId } = data
  const text = clean(data.text, 500, false, true)
  check([7, 30, 365].includes(days), '请选择拆信时间')
  const existing = clientId && future.find((l) => l.clientId === clientId)
  if (existing) {
    check(existing.text === text && existing.days === days, '这封信已封好')
    return { id: existing.id, opensAt: existing.opensAt }
  }
  check(future.filter((l) => date(l.createdAt) === day).length < 3, '今天已寄出 3 封，明天再来吧')
  check(future.filter((l) => !l.read).length < 30, '还有 30 封未拆的信')
  const id = ++sequence,
    opensAt = time + days * DAY
  future.push({ id, days, clientId, text, createdAt: time, opensAt, read: false })
  return { id, opensAt }
}

const version = (b) => Number(b.delivered) + 2 * Number(b.starred) + 4 * Number(!!b.reply)
const unread = () => bottles.filter((b) => allowed(b) && b.unread).length
function mail(method, path, data, time) {
  const day = date(time)
  const visibleMail = bottles.filter(allowed)
  if (method === 'GET') {
    const list = (incoming) =>
      visibleMail
        .filter((b) => b.incoming === incoming)
        .sort((a, b) => Number(b.unread) - Number(a.unread))
        .slice(0, 50)
        .map(({ peer, incoming, ...item }) => ({ ...item, version: version(item) }))
    return { received: list(true), sent: list(false), unread: unread() }
  }
  const peer = visitors.find((r) => visible(r.id))?.id ?? null
  if (path === 'bottles') {
    check(
      bottles.filter((b) => !b.incoming && date(b.createdAt) === day).length < 10,
      '今天已寄出 10 封，明天再来吧'
    )
    const text = clean(data.text, 120)
    const id = ++sequence,
      delivered = peer !== null
    bottles.unshift({
      id,
      peer,
      text,
      incoming: false,
      createdAt: time,
      delivered,
      unread: delivered,
      starred: delivered,
      reply: delivered ? '【示例回信】你的瓶子停在了灯塔下面。送你一颗星，晚安。' : null,
    })
    if (delivered) {
      echo('reply', id, peer, time)
      echo('star', id, peer, time)
    }
    return { id, delivered }
  }
  if (path === 'bottles/pick') {
    const other = [...visitors].reverse().find((r) => visible(r.id))
    if (!other || picked.has(day)) return { id: null }
    picked.add(day)
    return received(other.id, '明早想去看海。把第一声浪花也留给你。', time)
  }
  if (path === 'bottles/read') {
    for (const b of visibleMail) {
      if (data.ids && !data.ids.includes(b.id)) continue
      if (data.versions && data.versions[b.id] !== version(b)) continue
      b.unread = false
    }
    return { ok: true, unread: unread() }
  }
  const b = visibleMail.find((item) => item.id === data.id && item.incoming)
  check(b, '没找到这封来信')
  if (path === 'bottles/star') {
    check(!b.starred, '已经送过星星了')
    b.starred = true
  } else {
    check(!b.reply, '已经回复过了')
    b.reply = clean(data.text, 120)
  }
  b.unread = false
  return ok()
}

function moderate(path, { kind, id }, time) {
  let peer
  if (kind === 'room') peer = id
  if (kind === 'note') peer = notes.find((n) => n.id === id)?.author
  if (kind === 'bottle') peer = bottles.find((b) => b.id === id)?.peer
  if (kind === 'lamp' || kind === 'radio') {
    const pool = nights.get(nightOf(time))?.pool || []
    peer = pool.find((p) => p.opened && p.kind === kind && p.id === id)?.peer
  }
  check(
    visitors.some((r) => r.id === peer),
    '仅可在本页处理演示邻居的内容'
  )
  if (path === 'report') {
    hidden.add(kind + '/' + id)
    return { ok: true, local: true, message: '仅在本页隐藏，未提交举报' }
  }
  const stamp = new Date(time + ZONE).toISOString().slice(5, 16).replace('T', ' ')
  blocks.set(peer, { id: peer, label: names[kind] + ' · ' + stamp })
  return ok()
}

function route(path, data, options) {
  const time = now()
  const [key, params] = path.split('?')
  const query = new URLSearchParams(params)
  const method = options.method || (data ? 'POST' : 'GET')
  const expected = method === 'GET' ? query.get('expectedId') : data?.expectedId
  if (expected !== undefined && !(method === 'GET' && expected === null)) {
    check((expected === null && !own) || (own && String(expected) === String(SELF)), '试住身份已变化')
  }
  switch (method + ' ' + key) {
    case 'GET state':
      return {
        ...scene(rooms),
        ...sky(time),
        me: own?.id ?? null,
        growth: growth(),
        snapshot: lastPhoto,
        restricted: false,
        echoes: own ? inbox().filter((e) => !e.read).length : 0,
        bottles: unread(),
        due: future.filter((l) => !l.read && l.opensAt <= time).length,
        inbox: notes.find((n) => n.room === SELF && n.author !== SELF && allowedNote(n))?.id || 0,
      }
    case 'GET observation':
      return observation(query.get('date'), time)
    case 'GET porch':
    case 'POST porch/post':
    case 'POST porch/pick':
    case 'POST porch/thank':
    case 'POST porch/read':
      return porch(key, data, time, expected)
    case 'GET snapshot': {
      const picture = pictures.get(query.get('date') || lastPhoto)
      check(picture, '这天还没有合影，试试推进一天')
      return { ...picture, ...scene(picture.rooms) }
    }
    case 'POST event':
      if (data.event === 'share') return ok()
      check(data.event === 'visit')
      if (own) visits.add(date(time))
      return { growth: growth() }
    case 'POST room':
      return saveRoom(data, time)
    case 'POST knock':
      check(own, '请先点亮自己的房间')
      return { knocks: ++room(data.id).knocks }
    case 'GET notes': {
      const id = room(Number(query.get('id'))).id
      const before = Number(query.get('before') || Infinity)
      return {
        notes: notes
          .filter((n) => n.room === id && n.id < before && allowedNote(n))
          .slice(0, 50)
          .map(({ author, room, ...n }) => ({
            ...n,
            own: author === SELF,
            canDelete: author === SELF || id === SELF,
          })),
      }
    }
    case 'POST notes':
      check(own, '请先点亮自己的房间')
      return addNote(room(data.id).id, SELF, own.name, clean(data.text, 80), time)
    case 'GET blocks':
      return { blocks: [...blocks.values()] }
    case 'POST block':
    case 'POST report':
      return moderate(key, data, time)
    case 'POST unblock':
      check(blocks.delete(data.id), '未找到屏蔽记录')
      return ok()
    case 'GET moods':
      return moodMap(time)
  }
  if (method === 'DELETE' && /^notes\/\d+$/.test(key)) {
    const i = notes.findIndex((n) => n.id === Number(key.slice(6)))
    check(i >= 0 && (notes[i].author === SELF || notes[i].room === SELF), '无法移除这张便签')
    notes.splice(i, 1)
    return ok()
  }
  check(own, '请先点亮自己的房间')
  switch (method + ' ' + key) {
    case 'POST presence':
      own.lit = !!data.online
      return ok()
    case 'POST moods':
      check(data.mood === null || moods.includes(data.mood), '请选择一种心情')
      mood = data.mood ? { key: data.mood, day: date(time) } : null
      return ok()
    case 'GET portrait':
      return portrait(time)
    case 'GET future':
    case 'POST future':
    case 'POST future/open':
      return letters(method, key, data, time)
    case 'GET bottles':
    case 'POST bottles':
    case 'POST bottles/pick':
    case 'POST bottles/read':
    case 'POST bottles/reply':
    case 'POST bottles/star':
      return mail(method, key, data, time)
    default:
      throw new Error('单人试住不支持此操作')
  }
}

export async function api(path, data, options = {}) {
  // Mirror the JSON boundary. UI edits must never mutate the in-memory records directly.
  return JSON.parse(JSON.stringify(route(path, data, options)))
}
