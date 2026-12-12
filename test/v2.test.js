import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createHash, randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { createHouseServer } from '../server.js'
import { seeds } from '../public/seeds.js'
import { moderate } from '../scripts/moderate.js'
import { report } from '../lib/metrics.js'

const day = 86_400_000
const profile = {
  name: '时区旅人',
  message: '一扇旧窗户。',
  theme: 1,
  layout: 1,
  activity: 2,
  pet: 1,
  decor: 3,
  avatar: 2,
  music: 1,
}

// A keeper connection preserves an isolated database across real HTTP restarts.
// All users below have separate cookie jars and share the server clock only.
async function apartment(t, instant, { prepare, metricsEnabled = true } = {}) {
  const database = 'file:' + randomUUID() + '?mode=memory&cache=shared'
  const keeper = new DatabaseSync(database)
  let time = Date.parse(instant),
    server,
    origin
  function stop() {
    return server?.listening ? new Promise((resolve) => server.close(resolve)) : Promise.resolve()
  }
  t.after(async () => {
    await stop()
    keeper.close()
  })
  if (prepare) prepare(keeper)
  async function start() {
    server = createHouseServer({ database, seeds, metricsEnabled, now: () => time })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    origin = 'http://127.0.0.1:' + server.address().port
  }
  await start()
  function user(cookie = '') {
    return async (path, body, status = 200) => {
      const res = await fetch(origin + '/api/' + path, {
        headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' },
        method: body ? 'POST' : 'GET',
        body: body && JSON.stringify(body),
      })
      const token = res.headers.get('set-cookie')
      if (token) cookie = token.split(';')[0]
      const value = await res.json()
      assert.equal(res.status, status, path + ': ' + JSON.stringify(value))
      return value
    }
  }
  return {
    user,
    advance(ms) {
      time += ms
    },
    restart: async () => {
      await stop()
      await start()
    },
    review: (...args) => moderate(keeper, args, time),
    stats: () => report(keeper, time),
  }
}

test('growth survives opt-out and restart, counts only visited Beijing dates and guards every unlock', async (t) => {
  const { user, advance, restart, stats } = await apartment(t, '2026-12-31T23:59:59.999+08:00', {
    metricsEnabled: false,
  })
  const me = user()
  assert.equal((await me('event', { event: 'visit' })).growth, null)
  await me('room', { ...profile, decor: 4, days: 99 }, 403)
  assert.equal((await me('state')).me, null)
  const { id } = await me('room', profile)
  async function visit() {
    return (await me('event', { event: 'visit' })).growth
  }
  const setDecor = (decor, status = 200) => me('room', { ...profile, decor, growth: { days: 100 } }, status)
  assert.deepEqual(await visit(), { days: 1, lastDay: '2026-12-31' })
  await setDecor(4, 403)
  advance(1)
  await me('presence', { tabId: 'second', online: true })
  assert.equal((await me('state')).growth.days, 1)
  const tabs = await Promise.all([visit(), visit(), visit()])
  assert.ok(tabs.every((g) => g.days === 2 && g.lastDay === '2027-01-01'))
  assert.equal((await setDecor(4)).id, id)
  await setDecor(5, 403)
  advance(12 * day)
  assert.equal((await me('state')).growth.days, 2)
  assert.deepEqual(await visit(), { days: 3, lastDay: '2027-01-13' })
  await setDecor(5)
  await restart()
  assert.equal((await me('state')).rooms.find((r) => r.id === id).decor, 5)
  for (let days = 4; days <= 7; days++) {
    await setDecor(6, 403)
    advance(day)
    assert.equal((await visit()).days, days)
  }
  await setDecor(6)
  assert.equal((await me('state')).rooms.find((r) => r.id === id).decor, 6)
  assert.equal(stats().residents.n, 0)
})

test('upgrade a v1 database and reuse its original HTTP cookie, notes, counters and pre-weather archive', async (t) => {
  const token = 'Z'.repeat(43)
  const owner = createHash('sha256').update(token).digest('hex')
  const old = {
    date: '2026-12-01',
    capturedAt: Date.parse('2026-12-01T02:00:00+08:00'),
    online: 1,
    rooms: [...seeds, { ...profile, id: 19, knocks: 8, lit: true, demo: false }],
  }
  const { user, restart, stats } = await apartment(t, '2026-12-12T21:00:00+08:00', {
    prepare(db) {
      db.exec(`
        CREATE TABLE rooms(id INTEGER PRIMARY KEY, owner TEXT UNIQUE, profile TEXT NOT NULL,
          knocks INTEGER NOT NULL DEFAULT 0) STRICT;
        CREATE TABLE notes(id INTEGER PRIMARY KEY AUTOINCREMENT, room INTEGER NOT NULL REFERENCES rooms(id),
          author TEXT NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL, createdAt INTEGER NOT NULL) STRICT;
        CREATE TABLE snapshots(date TEXT PRIMARY KEY, payload TEXT NOT NULL) STRICT;
      `)
      db.prepare('INSERT INTO rooms VALUES(19,?,?,8)').run(owner, JSON.stringify(profile))
      db.prepare('INSERT INTO notes VALUES(13,19,?,?,?,?)').run(
        owner,
        profile.name,
        '旧日便签',
        old.capturedAt
      )
      db.prepare('INSERT INTO snapshots VALUES(?,?)').run(old.date, JSON.stringify(old))
    },
  })
  const me = user('twoam=' + token),
    other = user()
  const first = await me('state')
  assert.equal(first.me, 19)
  assert.equal(first.rooms.length, seeds.length + 1)
  assert.equal(first.online, 0)
  assert.equal(first.rooms.find((r) => r.id === 19).knocks, 8)
  assert.equal((await me('notes?id=19')).notes[0].canDelete, true)
  assert.equal((await other('notes?id=19')).notes[0].canDelete, false)
  const before = first.rooms.find((r) => r.id === 19)
  assert.equal((await me('event', { event: 'visit' })).growth.days, 1)
  await me('room', { ...profile, name: '旧房新灯', expectedId: 19, before })
  await restart()
  const fresh = await me('state')
  assert.equal(fresh.me, 19)
  assert.equal(fresh.rooms.find((r) => r.id === 19).name, '旧房新灯')
  assert.equal(fresh.growth.days, 1)
  assert.deepEqual(await me('snapshot'), old)
  assert.equal((await me('notes?id=19')).notes[0].text, '旧日便签')
  assert.equal(stats().residents.n, 0)
  assert.equal((await other('room', profile)).id, 20)
  assert.equal(stats().residents.n, 1)
})

test('02:00 freezes the shared sky and occupancy, applying current reciprocal blocks and review to each reader', async (t) => {
  const { user, advance, review } = await apartment(t, '2026-12-12T01:59:59+08:00')
  const a = user(),
    b = user(),
    guest = user()
  const left = (await a('room', profile)).id
  const right = (await b('room', { ...profile, name: '隔壁房客' })).id
  const scene = () => guest('snapshot?date=2026-12-12')
  advance(1000)
  const original = await scene()
  assert.equal(original.weather, 'storm')
  assert.equal(original.online, 2)
  assert.equal(original.weather, (await b('state')).weather)
  advance(3_600_000)
  const current = await a('state')
  assert.equal(current.online, 0)
  assert.notEqual(current.weather, original.weather)
  assert.deepEqual(await scene(), original)
  await a('block', { kind: 'room', id: right })
  async function visible(reader, ids) {
    const shot = await reader('snapshot')
    assert.equal(shot.online, ids.length)
    assert.equal(shot.weather, original.weather)
    assert.deepEqual(
      shot.rooms.filter((r) => !r.demo).map((r) => r.id),
      ids
    )
  }
  await visible(a, [left])
  await visible(b, [right])
  await visible(guest, [left, right])
  await guest('report', { kind: 'room', id: left })
  const ticket = String(review('list').reports[0].id)
  review('hide', ticket)
  await visible(guest, [right])
  const block = (await a('blocks')).blocks[0]
  // A suspended actor cannot change their safety settings. Restoring the
  // room must not lift a private, pre-existing block on its owner's behalf.
  await a('unblock', { id: block.id }, 403)
  await visible(b, [right])
  review('restore', ticket)
  await visible(guest, [left, right])
  await visible(b, [right])
  await a('unblock', { id: block.id })
  assert.deepEqual(await b('snapshot'), original)
  assert.deepEqual(await scene(), original)
})
