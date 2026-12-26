import { DatabaseSync } from 'node:sqlite'
import { openSocial } from './social.js'
import { openDiary } from './diary.js'
import { openMetrics } from './metrics.js'
import { openPorch } from './porch.js'
import { openNightMetrics } from './night-metrics.js'
import { forecast, growthLedger } from './seasons.js'
import { canPlace } from '../public/rewards.js'

export class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function requireInput(ok, message = '输入有误，请检查后重试') {
  if (!ok) throw new RequestError(400, message)
}

function line(value, min, max, field) {
  requireInput(typeof value === 'string' && value.isWellFormed())
  const s = value.trim().replace(/[\t\n\r]+/g, ' ')
  const length = [...s].length
  requireInput(!/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(s), '请去除特殊控制字符')
  requireInput(
    length >= min && length <= max && (!min || /[^\s\p{Cf}]/u.test(s)),
    field + '长度需为 ' + min + ' 至 ' + max + ' 字',
  )
  return s
}

function roomProfile(body) {
  const profile = {
    name: line(body.name, 1, 12, '昵称'),
    message: line(body.message, 0, 48, '心情'),
  }
  const options = { theme: 5, layout: 2, activity: 4, pet: 3, decor: 6, avatar: 3, music: 3 }
  for (const [field, max] of Object.entries(options)) {
    const n = body[field]
    requireInput(Number.isInteger(n) && n >= 0 && n <= max, '房间配置有误')
    profile[field] = n
  }
  return profile
}

function validTab(tabId) {
  requireInput(typeof tabId === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(tabId), '无效的页面标识')
  return tabId
}

function validId(id) {
  requireInput(Number.isSafeInteger(id) && id > 0, '编号有误')
  return id
}

function dayString(date) {
  requireInput(
    /^\d{4}-\d\d-\d\d$/.test(date) &&
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().slice(0, 10) === date,
    '日期有误',
  )
  return date
}

// Presence and rate windows are short-lived and intentionally reset on restart.
// Each open tab has its own lease. A lost close signal cannot leave a light on.
export function openHouse(database, seeds = []) {
  const db = new DatabaseSync(database)
  db.exec(`
    PRAGMA busy_timeout=3000;
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY,
      owner TEXT UNIQUE,
      profile TEXT NOT NULL,
      knocks INTEGER NOT NULL DEFAULT 0
    ) STRICT;
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room INTEGER NOT NULL REFERENCES rooms(id),
      author TEXT NOT NULL,
      name TEXT NOT NULL,
      text TEXT NOT NULL,
      createdAt INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS room_notes ON notes(room, id DESC);
    CREATE TABLE IF NOT EXISTS snapshots (
      date TEXT PRIMARY KEY,
      payload TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS observations (
      date TEXT PRIMARY KEY REFERENCES snapshots(date),
      online INTEGER NOT NULL,
      counts TEXT
    ) STRICT;
  `)

  // Only isolated tests and preview tools explicitly supply fixtures. The
  // normal entrypoint never inserts or updates an ownerless room.
  const fixtures = seeds.length > 0
  if (fixtures) {
    const insert = db.prepare('INSERT OR IGNORE INTO rooms(id, profile, knocks) VALUES (?, ?, ?)')
    for (const { id, knocks = 0, ...profile } of seeds) {
      insert.run(id, JSON.stringify(profile), knocks)
    }
  }
  // Legacy fixtures keep their IDs and foreign keys. A new database can
  // have real residents starting at 1, so never infer ownership from an ID.
  db.exec(`CREATE TEMP VIEW listed_rooms AS SELECT * FROM rooms ${fixtures ? '' : 'WHERE owner IS NOT NULL'}`)
  const sql = {
    rooms: db.prepare('SELECT id, owner IS NULL AS demo, profile, knocks FROM listed_rooms ORDER BY id'),
    residents: db.prepare('SELECT id FROM rooms WHERE owner IS NOT NULL'),
    owner: db.prepare('SELECT id, profile FROM rooms WHERE owner=?'),
    find: db.prepare('SELECT id, owner FROM listed_rooms WHERE id=?'),
    create: db.prepare('INSERT INTO rooms(owner, profile) VALUES (?, ?)'),
    edit: db.prepare('UPDATE rooms SET profile=? WHERE owner=?'),
    knock: db.prepare('UPDATE rooms SET knocks=knocks+1 WHERE id=? RETURNING knocks'),
    note: db.prepare(`SELECT n.author, n.room FROM notes n
      JOIN listed_rooms r ON r.id=n.room WHERE n.id=?`),
    post: db.prepare('INSERT INTO notes(room,author,name,text,createdAt) VALUES (?,?,?,?,?)'),
    remove: db.prepare('DELETE FROM notes WHERE id=?'),
    latest: db.prepare('SELECT max(date) AS date FROM snapshots'),
    save: db.prepare('INSERT OR IGNORE INTO snapshots(date,payload) VALUES (?,?)'),
    snapshot: db.prepare('SELECT payload FROM snapshots WHERE date=?'),
  }
  const tabs = new Map()
  const limits = new Map()
  const social = openSocial(db, { RequestError, line, limit, noteById: sql.note })
  const porch = openPorch(db, { RequestError, line, limit })
  const nights = openNightMetrics(db)
  const sender = db.prepare('SELECT sender FROM bottles WHERE id=?')
  const moderated = db.prepare("SELECT target FROM social_hidden WHERE kind='room'")
  const observe = db.prepare('INSERT INTO observations (date,online,counts) VALUES(?,?,?)')
  const observation = db.prepare('SELECT * FROM observations WHERE date=?')
  const recent = db.prepare('SELECT * FROM observations ORDER BY date DESC LIMIT 1')
  const metrics = openMetrics(db)
  const days = growthLedger(db)
  const diary = openDiary(db, { RequestError, line, limit })
  let latest = sql.latest.get().date
  let nextSweep = 0
  let lobby,
    refreshBy = 0

  function limit(key, time, duration, count = 1) {
    let entry = limits.get(key)
    if (!entry || entry.end <= time) {
      entry = { end: time + duration, n: 0 }
      limits.set(key, entry)
    }
    if (++entry.n > count) throw new RequestError(429, '先歇一会儿，再试一次吧')
  }

  function setLight(id, tab, online, time) {
    const leases = tabs.get(id) || new Map()
    // Extending a live lease cannot make the cached scene stale. All other
    // changes could turn a light on or off, so refresh for the next reader.
    if (!online || !(leases.get(tab) > time)) lobby = null
    leases.delete('') // Replace a new room's initial lease on its first heartbeat or exit.
    if (online) {
      if (leases.size >= 40 && !leases.has(tab)) throw new RequestError(429, '同时打开的窗口过多')
      leases.set(tab, time + 30_000)
    } else {
      leases.delete(tab)
    }
    if (leases.size) tabs.set(id, leases)
    else tabs.delete(id)
  }

  function view(time) {
    // Cache only the shared scene. Never include "me", notes or cookie material.
    if (lobby && time < refreshBy) return lobby
    refreshBy = Infinity
    let online = 0
    const rooms = sql.rooms.all().map(({ id, profile, demo, knocks }) => {
      const fields = JSON.parse(profile)
      const end = Math.max(0, ...(tabs.get(id)?.values() ?? []))
      const lit = demo ? !!fields.lit : end > time
      if (lit && !demo) {
        online++
        refreshBy = Math.min(refreshBy, end)
      }
      return { ...fields, id, lit, knocks, demo: !!demo }
    })
    lobby = { rooms, online }
    return lobby
  }

  // The timer handles an empty street; checking at request boundaries also captures
  // the scene before the first write during 02:00. Never reconstruct a missed day.
  function tick(time) {
    if (time >= nextSweep) {
      for (const [key, entry] of limits) if (entry.end <= time) limits.delete(key)
      for (const [id, leases] of tabs) {
        for (const [tab, end] of leases) if (end <= time) leases.delete(tab)
        if (!leases.size) tabs.delete(id)
      }
      nextSweep = time + 15_000
    }
    const local = new Date(time + 8 * 60 * 60 * 1000).toISOString()
    const date = local.slice(0, 10)
    if (local.slice(11, 16) !== '02:00' || latest === date) return
    const scene = view(time)
    const omitted = new Set(moderated.all().map((row) => row.target))
    const ids = scene.rooms.filter((r) => !r.demo && r.lit && !omitted.has(r.id)).map((r) => r.id)
    const counts = diary.distribution(time, ids)
    db.exec('BEGIN IMMEDIATE')
    try {
      const saved = sql.save.run(
        date,
        JSON.stringify({ ...scene, date, capturedAt: time, weather: forecast(time).weather }),
      )
      if (saved.changes) observe.run(date, ids.length, counts ? JSON.stringify(counts) : null)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    latest = sql.latest.get().date
  }

  function room(id) {
    const result = sql.find.get(validId(id))
    if (!result) throw new RequestError(404, '没有找到这个房间')
    return result
  }

  // Never modify the shared cached array for a single visitor.
  function visible(scene, hidden, self, residents) {
    if (!hidden.size && !residents) return scene
    const rooms = scene.rooms.filter((r) =>
      (r.id === self || !hidden.has(r.id)) && (!residents || (!r.demo && residents.has(r.id)))
    )
    return { ...scene, rooms, online: rooms.filter((r) => !r.demo && r.lit).length }
  }

  function handle({ method, path, query, body, user, ip, time, measure = true, diaryKey }) {
    tick(time)
    const me = sql.owner.get(user)
    const hidden = social.hiddenRooms(user)
    const restricted = !!me && hidden.has(me.id)
    function record(event) {
      if (!measure || restricted) return
      metrics.record(user, event, time)
      nights.record(user, event, time, body?.source)
    }
    function responded(owner) {
      if (me && owner && owner !== user && measure && !restricted) nights.record(owner, 'response', time)
    }
    function checkRoom(id) {
      const target = room(id)
      if (hidden.has(target.id) && me?.id !== target.id) throw new RequestError(404, '这扇窗暂时无法访问')
      return target
    }
    if (method === 'GET') {
      if (
        path === '/api/bottles' &&
        query.has('expectedId') &&
        (!me || query.get('expectedId') !== String(me.id))
      ) {
        throw new RequestError(409, '入住身份已变化，请重新打开漂流瓶')
      }
      if (path === '/api/state') {
        const inbox = me ? social.inbox(user, me.id) : 0
        return {
          ...visible(view(time), hidden, me?.id),
          me: me?.id ?? null,
          snapshot: latest,
          inbox,
          ...forecast(time),
          restricted,
          growth: me ? days.status(me.id) : null,
          bottles: me && !restricted ? social.unread(user) : 0,
          due: me ? diary.due(me.id, time) : 0,
          echoes: me && !restricted ? porch.count(user, me.id, time) : 0,
        }
      }
      if (path === '/api/observation') {
        const row = query.has('date') ? observation.get(dayString(query.get('date'))) : recent.get()
        if (!row && query.has('date')) throw new RequestError(404, '这天没有两点观察')
        return { report: row ? { date: row.date, online: row.online, counts: JSON.parse(row.counts) } : null }
      }
      if (path === '/api/snapshot') {
        const date = query.has('date') ? dayString(query.get('date')) : latest
        const shot = sql.snapshot.get(date)
        if (!shot) throw new RequestError(404, '这天还没有全景')
        // Some old photos omit the demo flag. Check ownership but keep the
        // original room details in the response and the stored photo intact.
        const residents = fixtures ? null : new Set(sql.residents.all().map((r) => r.id))
        return visible(JSON.parse(shot.payload), hidden, undefined, residents)
      }
      if (path === '/api/notes') {
        const target = checkRoom(Number(query.get('id')))
        const before = query.has('before') ? validId(Number(query.get('before'))) : Number.MAX_SAFE_INTEGER
        const notes = social.notes(user, target.id, before, target.owner)
        return { notes }
      }
    }
    if (method === 'POST' && path === '/api/presence') {
      if (!me) throw new RequestError(403, '请先住进一间房')
      requireInput(typeof body.online === 'boolean')
      limit('pulse:' + user, time, 60_000, 240)
      setLight(me.id, validTab(body.tabId), body.online, time)
      return { ok: true }
    }
    if (method !== 'GET') {
      limit('writes:' + ip, time, 60_000, 300)
      limit('guest:' + user, time, 60_000, 60)
    }
    if (method === 'POST' && path === '/api/event') {
      if (body.event === 'visit') {
        record('visit')
        if (me) {
          days.visit(me.id, time)
          record('active')
        }
        return { growth: me ? days.status(me.id) : null }
      }
      requireInput(body.event === 'share', '未知事件')
      if (me) record('share')
      return { ok: true }
    }
    if (method === 'POST' && path === '/api/room') {
      const data = roomProfile(body)
      if (!canPlace(data.decor, me ? days.status(me.id).days : 0))
        throw new RequestError(403, '这件陈设还没解锁')
      const profile = JSON.stringify(data)
      if (
        'expectedId' in body &&
        (body.expectedId !== (me?.id ?? null) ||
          (me && (!body.before || JSON.stringify(roomProfile(body.before)) !== me.profile)))
      ) {
        throw new RequestError(409, '房间已经变化，请重新打开布置页面')
      }
      const tab = body.tabId === undefined ? '' : validTab(body.tabId)
      if (me) {
        sql.edit.run(profile, user)
        lobby = null
        return { id: me.id }
      }
      limit('move-in:' + ip, time, 60 * 60_000, 30)
      const id = sql.create.run(user, profile).lastInsertRowid
      setLight(id, tab, true, time)
      days.visit(id, time)
      record('join')
      return { id }
    }
    const needsResidents =
      (path === '/api/bottles' && method === 'POST') || (path === '/api/moods' && method === 'GET')
    const liveIds = needsResidents
      ? view(time)
          .rooms.filter((r) => r.lit && !r.demo && !hidden.has(r.id))
          .map((r) => r.id)
      : []
    if (['/api/moods', '/api/portrait', '/api/future', '/api/future/open'].includes(path)) {
      const value = diary.handle({
        method,
        path,
        body,
        query,
        user,
        me,
        time,
        hidden,
        restricted,
        liveIds,
        diaryKey,
      })
      if (value !== undefined) return value
      throw new RequestError(405, '不支持这种请求')
    }
    if (path === '/api/porch' || path.startsWith('/api/porch/')) {
      const result = porch.handle({
        method,
        path,
        body,
        query,
        user,
        me,
        time,
        hidden,
        restricted,
        record,
        responded,
      })
      if (result !== undefined) return result
      throw new RequestError(405, '不支持这种请求')
    }
    if (restricted && method === 'POST') throw new RequestError(403, '该房间已暂停互动')
    if (method === 'POST' && !me && (path === '/api/knock' || path === '/api/notes'))
      throw new RequestError(403, '请先点亮自己的房间')
    if (method === 'POST' && path === '/api/knock') {
      const { id, owner } = checkRoom(body.id)
      limit('knock:' + user + ':' + id, time, 5_000)
      lobby = null
      const result = sql.knock.get(id)
      if (owner && owner !== user) record('interact')
      return result
    }
    if (method === 'POST' && path === '/api/notes') {
      const { id, owner } = checkRoom(body.id)
      const text = line(body.text, 1, 80, '留言')
      limit('note:' + user + ':' + id, time, 3_000)
      const name = JSON.parse(me.profile).name
      const noteId = sql.post.run(id, user, name, text, time).lastInsertRowid
      if (owner && owner !== user) record('interact')
      responded(owner)
      return { id: noteId }
    }
    if (method === 'DELETE' && /^\/api\/notes\/\d+$/.test(path)) {
      const id = validId(Number(path.slice('/api/notes/'.length)))
      const note = sql.note.get(id)
      if (!note) throw new RequestError(404, '留言已不存在')
      if (user !== note.author && me?.id !== note.room)
        throw new RequestError(403, '只有作者或房主能移除留言')
      sql.remove.run(id)
      return { ok: true }
    }
    const result = social.handle({ method, path, body, user, me, time, liveIds })
    if (result !== undefined) {
      if (measure && !restricted && method === 'POST') {
        if (path === '/api/bottles') metrics.sent(result.id, time)
        if (path === '/api/bottles/reply') metrics.replied(body.id, time)
        if (path === '/api/bottles/reply' || path === '/api/bottles/star')
          responded(sender.get(body.id)?.sender)
      }
      if (
        me &&
        method === 'POST' &&
        ((path === '/api/bottles' && result.delivered) ||
          (path === '/api/bottles/pick' && result.id) ||
          path === '/api/bottles/reply' ||
          path === '/api/bottles/star')
      )
        record('interact')
      return result
    }
    throw new RequestError(404, '没有找到这个接口')
  }

  return { handle, tick, close: () => db.close() }
}
