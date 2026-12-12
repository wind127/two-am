import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'
import { localDay } from './seasons.js'

const DAY = 86_400_000
const moodKeys = ['miss', 'work', 'linger', 'quiet', 'hope', 'rest']
const durations = [7, 30, 365]
const readPaths = new Set(['/api/moods', '/api/portrait', '/api/future'])
const writePaths = new Set(['/api/moods', '/api/future', '/api/future/open'])
const midnight = (time) => Date.parse(localDay(time) + 'T00:00:00+08:00')

// Session-derived keys are supplied only to the two private POST endpoints.
// Bind each sealed payload to its owner, location, and original schedule.
function header({ id, room, createdAt, opensAt, request }, user) {
  return Buffer.from(JSON.stringify(['future/v1', user, id, room, createdAt, opensAt, request]))
}
function seal(key, letter, user, text) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, nonce)
  cipher.setAAD(header(letter, user))
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
  return Buffer.concat([nonce, cipher.getAuthTag(), encrypted])
}
function unseal(key, letter, user) {
  const data = letter.payload
  const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12))
  cipher.setAAD(header(letter, user))
  cipher.setAuthTag(data.subarray(12, 28))
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString('utf8')
}

export function openDiary(db, { RequestError }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS future_letters (
      id INTEGER PRIMARY KEY,
      room INTEGER NOT NULL REFERENCES rooms(id),
      createdAt INTEGER NOT NULL,
      opensAt INTEGER NOT NULL CHECK(opensAt > createdAt),
      request TEXT,
      payload BLOB NOT NULL,
      openedAt INTEGER,
      UNIQUE(room,request)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS future_created ON future_letters(room, createdAt);
    CREATE INDEX IF NOT EXISTS future_unread ON future_letters(room, opensAt) WHERE openedAt IS NULL;
  `)

  // Mood is opt-in, ephemeral and deliberately absent from the history and backup.
  const choices = new Map()
  let moodDay
  function moods({ method, body, me, time, hidden, restricted, liveIds }) {
    const today = localDay(time)
    if (moodDay !== today) {
      choices.clear()
      moodDay = today
    }
    if (method === 'POST') {
      if (body.mood === null) choices.delete(me.id)
      else {
        if (restricted) throw new RequestError(403, '该房间已暂停公开互动')
        if (!moodKeys.includes(body.mood)) throw new RequestError(400, '请选择一种心情')
        choices.set(me.id, body.mood)
      }
      return { ok: true }
    }
    const byMood = new Map(moodKeys.map((key) => [key, []]))
    for (const id of liveIds) {
      if (!hidden.has(id)) byMood.get(choices.get(id))?.push(id)
    }
    return {
      mine: choices.get(me?.id) ?? null,
      groups: moodKeys.map((key) => ({ key, ids: byMood.get(key) })),
    }
  }

  const visits = db.prepare('SELECT count(*) AS days FROM room_days WHERE room=? AND day BETWEEN ? AND ?')
  // Old bottles have creation timestamps but no independent delivery or reply
  // timestamps. Count only the current state of bottles created in the window.
  const activity = db.prepare(`
    SELECT
      count(*) FILTER (WHERE sender=$user) AS sent,
      count(*) FILTER (WHERE recipient=$user) AS received,
      count(*) FILTER (WHERE recipient=$user AND reply IS NOT NULL) AS replies,
      count(*) FILTER (WHERE sender=$user AND reply IS NOT NULL) AS answered,
      count(*) FILTER (WHERE sender=$user AND starred=1) AS stars
    FROM bottles b
    LEFT JOIN rooms peer ON peer.owner=CASE WHEN b.sender=$user THEN b.recipient ELSE b.sender END
    WHERE (b.sender=$user OR b.recipient=$user) AND b.createdAt BETWEEN $since AND $time
      AND NOT $restricted
      AND NOT EXISTS (SELECT 1 FROM social_hidden WHERE kind='bottle' AND target=b.id)
      AND (peer.id IS NULL OR peer.id NOT IN (SELECT value FROM json_each($hidden)))
  `)
  function portrait({ me, user, time, hidden, restricted }) {
    const since = midnight(time) - 6 * DAY
    const from = localDay(since),
      to = localDay(time)
    const { days } = visits.get(me.id, from, to)
    return {
      from,
      to,
      days,
      ...activity.get({
        user,
        since,
        time,
        hidden: JSON.stringify([...hidden]),
        restricted: restricted ? 1 : 0,
      }),
    }
  }

  const index = db.prepare(`
    SELECT id,createdAt,opensAt,openedAt IS NOT NULL AS read
    FROM future_letters WHERE room=?
    ORDER BY openedAt IS NOT NULL, CASE WHEN openedAt IS NULL THEN opensAt END, createdAt DESC,id DESC
  `)
  const waiting = db.prepare(
    'SELECT count(*) AS n FROM future_letters WHERE room=? AND openedAt IS NULL AND opensAt<=?'
  )
  const pending = db.prepare('SELECT count(*) AS n FROM future_letters WHERE room=? AND openedAt IS NULL')
  const today = db.prepare('SELECT count(*) AS n FROM future_letters WHERE room=? AND createdAt>=?')
  const find = db.prepare('SELECT * FROM future_letters WHERE room=? AND id=?')
  const previous = db.prepare('SELECT * FROM future_letters WHERE room=? AND request=?')
  const save = db.prepare(
    'INSERT INTO future_letters(id,room,createdAt,opensAt,request,payload) VALUES(?,?,?,?,?,?)'
  )
  const nextId = db.prepare('SELECT coalesce(max(id),0)+1 AS id FROM future_letters')
  const read = db.prepare('UPDATE future_letters SET openedAt=? WHERE room=? AND id=? AND openedAt IS NULL')
  const due = (room, time) => waiting.get(room, time).n

  function unlock(key, letter, user) {
    try {
      return unseal(key, letter, user)
    } catch {
      throw new RequestError(503, '这封信暂时无法验证，请稍后重试')
    }
  }

  function send({ body, me, user, time, diaryKey }) {
    const { days, clientId } = body
    if (!durations.includes(days)) throw new RequestError(400, '请选择 7 天、30 天或 365 天')
    if (clientId !== undefined && (typeof clientId !== 'string' || !/^[\w-]{1,80}$/.test(clientId)))
      throw new RequestError(400, '请求编号无效')
    if (typeof body.text !== 'string' || !body.text.isWellFormed())
      throw new RequestError(400, '信件格式有误')
    const text = body.text.replace(/\r\n?/g, '\n').replace(/\t/g, ' ').trim()
    if (!/[^\s\p{Cf}]/u.test(text) || [...text].length > 500)
      throw new RequestError(400, '请写下 1 至 500 字')
    if (/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(text.replaceAll('\n', '')))
      throw new RequestError(400, '请去除特殊控制字符')
    const room = me.id,
      opensAt = time + days * DAY
    const request =
      clientId === undefined
        ? null
        : createHmac('sha256', diaryKey).update('request/v1/').update(clientId).digest('hex')
    // Reserve the id, enforce both quotas, and write the sealed payload in one
    // transaction. Never persist plaintext or a content fingerprint, even for retries.
    db.exec('BEGIN IMMEDIATE')
    try {
      const existing = request && previous.get(room, request)
      if (existing) {
        if (
          existing.opensAt - existing.createdAt !== days * DAY ||
          unlock(diaryKey, existing, user) !== text
        )
          throw new RequestError(409, '重复的请求编号，请确认上次寄信结果')
        db.exec('COMMIT')
        return { id: existing.id, opensAt: existing.opensAt }
      }
      if (today.get(room, midnight(time)).n >= 3) throw new RequestError(429, '今天已寄出 3 封，明天再来吧')
      if (pending.get(room).n >= 30) throw new RequestError(429, '还有 30 封未拆的信，先等它们抵达吧')
      const { id } = nextId.get()
      const payload = seal(diaryKey, { id, room, createdAt: time, opensAt, request }, user, text)
      save.run(id, room, time, opensAt, request, payload)
      db.exec('COMMIT')
      return { id, opensAt }
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  function handle(req) {
    const { method, path, body, query, user, me, time, diaryKey } = req
    const get = method === 'GET'
    if ((get && !readPaths.has(path)) || (!get && (method !== 'POST' || !writePaths.has(path)))) return
    if (path === '/api/moods' && get) return moods(req)
    const expected = get ? query.get('expectedId') : body.expectedId
    if (!me && expected == null) throw new RequestError(403, '请先点亮自己的房间')
    if (!me || expected !== (get ? String(me.id) : me.id))
      throw new RequestError(409, '入住身份已变化，请重新打开')
    if (path === '/api/moods') return moods(req)
    if (path === '/api/portrait') return portrait(req)
    if (get) {
      const letters = index.all(me.id).map(({ id, createdAt, opensAt, read }) => ({
        id,
        createdAt,
        opensAt,
        days: (opensAt - createdAt) / DAY,
        read: !!read,
        ready: opensAt <= time,
      }))
      return { letters }
    }
    if (!Buffer.isBuffer(diaryKey) || diaryKey.length !== 32)
      throw new RequestError(503, '暂时无法打开私人信箱')
    if (path === '/api/future') return send(req)
    const { id } = body
    if (!Number.isSafeInteger(id) || id < 1) throw new RequestError(400, '信件编号有误')
    const letter = find.get(me.id, id)
    if (!letter) throw new RequestError(404, '没有这封信')
    if (time < letter.opensAt) throw new RequestError(403, '还没到拆信时间')
    const text = unlock(diaryKey, letter, user)
    if (letter.openedAt === null) read.run(time, me.id, id)
    return { id, createdAt: letter.createdAt, opensAt: letter.opensAt, text }
  }
  // Only output a distribution when at least ten lit residents opted in.
  // Their ephemeral room selections are never returned by this helper.
  function distribution(time, ids) {
    if (moodDay !== localDay(time)) return null
    const counts = moodKeys.map(() => 0)
    let total = 0
    for (const id of ids) {
      const i = moodKeys.indexOf(choices.get(id))
      if (i < 0) continue
      counts[i]++
      total++
    }
    return total < 10 ? null : counts
  }
  return { handle, due, distribution }
}
