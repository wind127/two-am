import { DatabaseSync } from 'node:sqlite'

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
    field + '长度需为 ' + min + ' 至 ' + max + ' 字'
  )
  return s
}

function roomProfile(body) {
  const profile = {
    name: line(body.name, 1, 12, '昵称'),
    message: line(body.message, 0, 48, '心情'),
  }
  const options = { theme: 5, layout: 2, activity: 4, pet: 3, decor: 3, avatar: 3, music: 3 }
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
    '日期有误'
  )
  return date
}

// Presence and rate windows are short-lived and intentionally reset on restart.
// Each open tab has its own lease. A lost close signal cannot leave a light on.
export function openHouse(database, seeds) {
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
  `)

  const seedRoom = db.prepare(`
    INSERT INTO rooms(id, profile, knocks) VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET profile = excluded.profile WHERE rooms.owner IS NULL
  `)
  for (const seed of seeds) {
    const { id, knocks = 0, ...profile } = seed
    seedRoom.run(id, JSON.stringify(profile), knocks)
  }
  const sql = {
    rooms: db.prepare('SELECT id, owner IS NULL AS demo, profile, knocks FROM rooms ORDER BY id'),
    owner: db.prepare('SELECT id, profile FROM rooms WHERE owner=?'),
    find: db.prepare('SELECT id, owner FROM rooms WHERE id=?'),
    create: db.prepare('INSERT INTO rooms(owner, profile) VALUES (?, ?)'),
    edit: db.prepare('UPDATE rooms SET profile=? WHERE owner=?'),
    knock: db.prepare('UPDATE rooms SET knocks=knocks+1 WHERE id=? RETURNING knocks'),
    notes: db.prepare('SELECT * FROM notes WHERE room=? AND id<? ORDER BY id DESC LIMIT 50'),
    note: db.prepare('SELECT author, room FROM notes WHERE id=?'),
    inbox: db.prepare('SELECT id FROM notes WHERE room=? AND author<>? ORDER BY id DESC LIMIT 1'),
    post: db.prepare('INSERT INTO notes(room,author,name,text,createdAt) VALUES (?,?,?,?,?)'),
    remove: db.prepare('DELETE FROM notes WHERE id=?'),
    latest: db.prepare('SELECT max(date) AS date FROM snapshots'),
    save: db.prepare('INSERT OR IGNORE INTO snapshots(date,payload) VALUES (?,?)'),
    snapshot: db.prepare('SELECT payload FROM snapshots WHERE date=?'),
  }
  const tabs = new Map()
  const limits = new Map()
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
    sql.save.run(date, JSON.stringify({ ...view(time), date, capturedAt: time }))
    latest = sql.latest.get().date
  }

  function room(id) {
    const result = sql.find.get(validId(id))
    if (!result) throw new RequestError(404, '没有找到这个房间')
    return result
  }

  function handle({ method, path, query, body, user, ip, time }) {
    tick(time)
    const me = sql.owner.get(user)
    if (method === 'GET') {
      if (path === '/api/state') {
        const inbox = me ? (sql.inbox.get(me.id, user)?.id ?? 0) : 0
        return { ...view(time), me: me?.id ?? null, snapshot: latest, inbox }
      }
      if (path === '/api/snapshot') {
        const date = query.has('date') ? dayString(query.get('date')) : latest
        const shot = sql.snapshot.get(date)
        if (!shot) throw new RequestError(404, '这天还没有全景')
        return JSON.parse(shot.payload)
      }
      if (path === '/api/notes') {
        const target = room(Number(query.get('id')))
        const before = query.has('before') ? validId(Number(query.get('before'))) : Number.MAX_SAFE_INTEGER
        const notes = sql.notes.all(target.id, before).map(({ id, name, text, createdAt, author }) => ({
          id,
          name,
          text,
          createdAt,
          canDelete: user === author || user === target.owner,
        }))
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
    if (method === 'POST' && path === '/api/room') {
      const profile = JSON.stringify(roomProfile(body))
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
      return { id }
    }
    if (method === 'POST' && path === '/api/knock') {
      const { id } = room(body.id)
      limit('knock:' + user + ':' + id, time, 5_000)
      lobby = null
      return sql.knock.get(id)
    }
    if (method === 'POST' && path === '/api/notes') {
      const { id } = room(body.id)
      const text = line(body.text, 1, 80, '留言')
      limit('note:' + user + ':' + id, time, 3_000)
      const name = me ? JSON.parse(me.profile).name : '夜游客'
      return { id: sql.post.run(id, user, name, text, time).lastInsertRowid }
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
    throw new RequestError(404, '没有找到这个接口')
  }

  return { handle, tick, close: () => db.close() }
}
