import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { openHouse } from '../lib/house.js'
import { createHouseServer } from '../server.js'

const sample = {
  name: '样板窗',
  message: '不可进入汇总的独白',
  theme: 1, layout: 1, activity: 1, pet: 1, decor: 1, avatar: 1, music: 1,
}
const seeds = [{ ...sample, id: 1, lit: true, demo: true, knocks: 0 }]
const midnightPlusTwo = Date.parse('2026-12-31T18:00:00.000Z') // 2027-01-01, Beijing
const day = 86_400_000

function apartment(t) {
  const file = 'file:' + randomUUID() + '?mode=memory&cache=shared'
  const db = new DatabaseSync(file)
  let house = openHouse(file, seeds)
  let time = midnightPlusTwo - 1000
  t.after(() => {
    house.close()
    db.close()
  })
  const request = (user, endpoint, body) => {
    const [path, query] = endpoint.split('?')
    return house.handle({
      user,
      ip: 'localhost',
      time,
      method: body ? 'POST' : 'GET',
      path: '/api/' + path,
      query: new URLSearchParams(query),
      body,
      measure: false,
    })
  }
  return {
    db,
    read: (query = '') => request('guest', 'observation' + query),
    add(mood) {
      const user = randomUUID()
      const { id } = request(user, 'room', { ...sample, name: '深夜住户' })
      const choose = (mood) => request(user, 'moods', { expectedId: id, mood })
      if (mood) choose(mood)
      return {
        id,
        choose,
        light: (online) => request(user, 'presence', { tabId: 'tab', online }),
      }
    },
    tick(ms) {
      time = midnightPlusTwo + ms
      house.tick(time)
    },
    restart() {
      house.close()
      house = openHouse(file, seeds)
    },
  }
}

test('02:00 Beijing observation starts empty, validates dates and never backfills a missed minute', (t) => {
  const { read, tick, restart } = apartment(t)
  assert.deepEqual(read(), { report: null })
  for (const date of ['', '2027-1-1', '2027-02-29', '2027-13-01', 'not-a-day'])
    assert.throws(() => read('?date=' + date), { status: 400 })
  assert.throws(() => read('?date=2026-12-31'), { status: 404 })
  tick(-1)
  assert.deepEqual(read(), { report: null })
  tick(60_000)
  assert.deepEqual(read(), { report: null })
  restart()
  tick(day + 59_999)
  const expected = { report: { date: '2027-01-02', online: 0, counts: null } }
  assert.deepEqual(read(), expected)
  assert.deepEqual(read('?date=2027-01-02'), expected)
  assert.throws(() => read('?date=2027-01-01'), { status: 404 })
  tick(day * 2 + 61_000)
  assert.deepEqual(read(), expected)
  assert.throws(() => read('?date=2027-01-03'), { status: 404 })
})

test('automatic observation excludes hidden, dark and sample rooms, suppresses nine opt-ins even with ten lights', (t) => {
  const { add, db, tick, read } = apartment(t)
  for (let i = 0; i < 9; i++) add('quiet')
  add('miss').choose(null)
  add('work').light(false)
  db.prepare("INSERT INTO social_hidden VALUES ('room',?)").run(add('hope').id)
  tick(0)
  // Check the scheduled write before a GET could itself trigger a capture.
  const row = db.prepare('SELECT date,online,counts FROM observations').get()
  const expected = { date: '2027-01-01', online: 10, counts: null }
  assert.deepEqual({ ...row }, expected)
  assert.deepEqual(read(), { report: expected })
})

test('ten opt-ins yield only aggregate categories, fixed at capture and readable by date after restart', (t) => {
  const { add, db, tick, restart, read } = apartment(t)
  const first = add('miss')
  for (const mood of ['work', 'work', 'linger', 'quiet', 'quiet', 'quiet', 'hope', 'rest', 'rest'])
    add(mood)
  const extra = add()
  tick(0)
  const expected = { report: { date: '2027-01-01', online: 11, counts: [1, 2, 1, 3, 1, 2] } }
  assert.deepEqual(read(), expected)
  first.light(false)
  extra.choose('miss')
  add('work')
  tick(59_999)
  assert.deepEqual(read(), expected)
  restart()
  assert.deepEqual(read(), expected)
  tick(day)
  assert.deepEqual(read(), { report: { date: '2027-01-02', online: 0, counts: null } })
  assert.deepEqual(read('?date=2027-01-01'), expected)
  assert.equal(db.prepare('SELECT count(*) AS n FROM observations').get().n, 2)
  const saved = db.prepare('SELECT * FROM observations ORDER BY date LIMIT 1').get()
  assert.deepEqual({ ...saved }, { ...expected.report, counts: JSON.stringify(expected.report.counts) })
})

async function street(t) {
  let time = midnightPlusTwo - 120_000
  const server = createHouseServer({ database: ':memory:', seeds, now: () => time, metricsEnabled: false })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const origin = 'http://127.0.0.1:' + server.address().port
  function browser() {
    let cookie = ''
    async function call(endpoint, data, sceneKey) {
      const headers = { Origin: origin, Cookie: cookie, 'Content-Type': 'application/json' }
      if (sceneKey) headers['X-Scene-Key'] = sceneKey
      const res = await fetch(origin + '/api/' + endpoint, {
        headers,
        method: data ? 'POST' : 'GET',
        body: data ? JSON.stringify(data) : undefined,
      })
      if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
      assert.equal(res.headers.get('cache-control'), 'no-store')
      const result = await res.json()
      assert.equal(res.status, 200, JSON.stringify(result))
      return result
    }
    return { call, state: (key) => call('state', undefined, key) }
  }
  return { browser, advance(ms) { time += ms } }
}

function full(state, ids, online) {
  assert.deepEqual(state.rooms.map((r) => r.id), ids)
  assert.equal(state.online, online)
  assert.equal(state.rooms.filter((r) => r.lit && !r.demo).length, online)
  assert.equal(state.sceneKey, createHash('sha256').update(JSON.stringify(state.rooms)).digest('base64url'))
  assert.ok(state.rooms.every((r) => !('owner' in r) && !('user' in r)))
}

function sameWindows(state, key) {
  assert.ok(!Object.hasOwn(state, 'rooms'))
  assert.equal(state.sceneKey, key)
}

test('X-Scene-Key omits only unchanged rooms, never an updated inbox or a different visitor’s identity', async (t) => {
  const { browser } = await street(t)
  const a = browser(), b = browser(), guest = browser()
  await a.call('room', { ...sample, name: '收信人' })
  await b.call('room', { ...sample, name: '送信人' })
  const original = await a.state()
  full(original, [1, 2, 3], 2)
  assert.equal(original.inbox, 0)
  const { sceneKey } = original
  const note = await b.call('notes', { id: 2, text: '窗边小纸条' })
  const fresh = await a.state(sceneKey)
  sameWindows(fresh, sceneKey)
  assert.deepEqual([fresh.me, fresh.inbox, fresh.echoes], [2, note.id, 1])
  for (const [other, id] of [[b, 3], [guest, null]]) {
    const personal = await other.state(sceneKey)
    sameWindows(personal, sceneKey)
    assert.deepEqual([personal.me, personal.inbox, personal.echoes], [id, 0, 0])
  }
  // An old client without the header still gets a complete current scene.
  const legacy = await a.state()
  assert.deepEqual(legacy, { rooms: original.rooms, ...fresh })
  assert.deepEqual(await a.state('unknown'), legacy)
})

test('the scene key follows the smallest visible set through a two-way block, hidden edits and unblock', async (t) => {
  const { browser } = await street(t)
  const a = browser(), b = browser(), c = browser()
  await a.call('room', { ...sample, name: '甲' })
  await b.call('room', { ...sample, name: '乙' })
  await c.call('room', { ...sample, name: '丙' })
  const initial = await a.state()
  full(initial, [1, 2, 3, 4], 3)
  await a.call('block', { kind: 'room', id: 3 })
  const ar = await a.state(initial.sceneKey)
  const br = await b.state(initial.sceneKey)
  full(ar, [1, 2, 4], 2)
  full(br, [1, 3, 4], 2)
  assert.notEqual(ar.sceneKey, br.sceneKey)
  assert.notEqual(ar.sceneKey, initial.sceneKey)
  sameWindows(await c.state(initial.sceneKey), initial.sceneKey)
  assert.deepEqual(await a.state(), ar)

  await b.call('room', { ...sample, name: '乙搬了台灯' })
  sameWindows(await a.state(ar.sceneKey), ar.sceneKey)
  const changed = await c.state(initial.sceneKey)
  full(changed, [1, 2, 3, 4], 3)
  assert.equal(changed.rooms[2].name, '乙搬了台灯')
  assert.notEqual(changed.sceneKey, initial.sceneKey)
  const { blocks } = await a.call('blocks')
  await a.call('unblock', { id: blocks[0].id })
  const restored = await a.state(ar.sceneKey)
  full(restored, [1, 2, 3, 4], 3)
  assert.equal(restored.sceneKey, changed.sceneKey)
  assert.deepEqual(restored.rooms, changed.rooms)
  assert.notEqual(restored.sceneKey, ar.sceneKey)
  assert.deepEqual((await b.state(br.sceneKey)).rooms, changed.rooms)
})

test('a knock, explicit lights off and lease expiry refresh X-Scene-Key and return current room values', async (t) => {
  const { browser, advance } = await street(t)
  const a = browser(), b = browser()
  await a.call('room', { ...sample, name: '甲' })
  await b.call('room', { ...sample, name: '乙' })
  const initial = await a.state()
  await b.call('knock', { id: 2 })
  const knocked = await a.state(initial.sceneKey)
  full(knocked, [1, 2, 3], 2)
  assert.equal(knocked.rooms[1].knocks, 1)
  await b.call('presence', { online: false, tabId: 'window' })
  const dark = await a.state(knocked.sceneKey)
  full(dark, [1, 2, 3], 1)
  assert.equal(dark.rooms[2].lit, false)
  advance(29_999)
  sameWindows(await a.state(dark.sceneKey), dark.sceneKey)
  advance(1)
  const empty = await a.state(dark.sceneKey)
  full(empty, [1, 2, 3], 0)
  assert.equal(empty.rooms[1].lit, false)
})
