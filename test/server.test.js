import assert from 'node:assert/strict'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { createHouseServer } from '../server.js'

const profile = {
  name: '七月',
  message: '刚给猫换了水',
  theme: 5,
  layout: 2,
  activity: 4,
  pet: 3,
  decor: 3,
  avatar: 3,
  music: 3,
}
const seeds = Array.from({ length: 18 }, (_, i) => ({
  ...profile,
  id: i + 1,
  name: '夜邻' + (i + 1),
  lit: i % 2 === 0,
  demo: true,
  knocks: 2,
}))

// Real HTTP requests and independent cookie jars. Use a controllable clock instead of sleeps.
async function setup(t, options = {}) {
  let time = Date.parse('2026-12-12T01:59:55+08:00')
  let server, base
  const close = () => new Promise((resolve) => server.close(resolve))
  async function start() {
    server = createHouseServer({
      seeds,
      database: ':memory:',
      now: () => time,
      assets: import.meta.dirname,
      ...options,
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    base = 'http://127.0.0.1:' + server.address().port
  }
  await start()
  t.after(close)
  function browser() {
    let cookie = ''
    return async (path, data, status = 200, method = data ? 'POST' : 'GET') => {
      const res = await fetch(base + '/api/' + path, {
        method,
        headers: { 'Content-Type': 'application/json', Cookie: cookie, Origin: base },
        body: data ? JSON.stringify(data) : undefined,
      })
      const setCookie = res.headers.get('set-cookie')
      if (setCookie) {
        assert.match(setCookie, /HttpOnly/)
        assert.match(setCookie, /SameSite=Strict/)
        cookie = setCookie.split(';')[0]
      }
      const body = await res.json()
      assert.equal(res.status, status, JSON.stringify(body))
      if (status >= 400) assert.match(body.error, /[\u4e00-\u9fff]/)
      return body
    }
  }
  return {
    browser,
    base,
    tick: (ms) => {
      time += ms
    },
    restart: async () => {
      await close()
      await start()
    },
  }
}

test('real occupancy excludes sample lights and room edits are bound to a cookie', async (t) => {
  const { browser } = await setup(t)
  const a = browser(),
    b = browser()
  const lobby = await a('state')
  assert.equal(lobby.online, 0)
  assert.equal(lobby.me, null)
  assert.deepEqual(lobby.rooms, seeds)
  assert.equal((await a('room', profile)).id, 19)
  assert.equal((await b('room', { ...profile, id: 19, demo: true, knocks: 123 })).id, 20)
  const next = { ...profile, message: '明天见' }
  assert.equal((await a('room', next)).id, 19)
  const view = await b('state')
  assert.equal(view.me, 20)
  assert.equal(view.online, 2)
  assert.deepEqual(view.rooms[18], { ...next, id: 19, demo: false, lit: true, knocks: 0 })
  assert.deepEqual(view.rooms[19], { ...profile, id: 20, demo: false, lit: true, knocks: 0 })
  assert.equal((await a('state')).me, 19)
})

test('a stale or missing browser identity cannot accidentally move in twice or overwrite a newer draft', async (t) => {
  const { browser } = await setup(t)
  const a = browser()
  const create = { ...profile, expectedId: null }
  await a('room', create, 409) // no cookie yet
  assert.equal((await a('state')).rooms.length, seeds.length)
  const { id } = await a('room', create)
  await a('room', create, 409)
  const edit = { ...profile, name: '改名了', expectedId: id, before: profile }
  await a('room', edit)
  await a('room', { ...edit, name: '旧稿' }, 409)
  const lost = browser()
  await lost('state')
  await lost('room', edit, 409)
  assert.equal((await a('state')).rooms.at(-1).name, edit.name)
  assert.equal((await lost('state')).rooms.length, seeds.length + 1)
})

test('guests can read notes but cannot knock or post until their own cookie has a room', async (t) => {
  const { browser } = await setup(t)
  const owner = browser(), guest = browser()
  const { id } = await owner('room', profile)
  await owner('notes', { id, text: '窗边的月亮' })
  const before = await owner('state')
  const denied = { error: '请先点亮自己的房间' }
  assert.deepEqual(await guest('knock', { id, expectedId: id }, 403), denied)
  const draft = { id, name: '冒充房主', text: '晚上好' }
  assert.deepEqual(await guest('notes', draft, 403), denied)
  const { notes } = await guest('notes?id=' + id)
  assert.deepEqual(notes.map((note) => note.text), ['窗边的月亮'])
  assert.deepEqual(await owner('state'), before)

  // Rejected requests must not consume the interaction-specific cooldowns.
  await guest('room', { ...profile, name: '刚来的邻居' })
  assert.equal((await guest('knock', { id })).knocks, 1)
  await guest('notes', draft)
  assert.equal((await owner('notes?id=' + id)).notes[0].name, '刚来的邻居')
})

test('new-note signal is private to its recipient and excludes their own note', async (t) => {
  const { browser } = await setup(t)
  const resident = browser(),
    visitor = browser()
  const { id } = await resident('room', profile)
  await visitor('room', profile)
  await resident('notes', { id, text: '自己的便签' })
  assert.equal((await resident('state')).inbox, 0)
  const note = await visitor('notes', { id, text: '月色真好' })
  assert.equal((await resident('state')).inbox, note.id)
  assert.equal((await visitor('state')).inbox, 0)
  await resident('notes/' + note.id, null, 200, 'DELETE')
  assert.equal((await resident('state')).inbox, 0)
})

test('fallback radio serves three distinct non-silent PCM loops and supports byte ranges', async (t) => {
  const { base } = await setup(t)
  const clips = []
  for (const n of [1, 2, 3]) {
    const url = base + '/radio/' + n + '.wav'
    const res = await fetch(url)
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('content-type'), 'audio/wav')
    const wav = Buffer.from(await res.arrayBuffer())
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
    assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
    assert.equal(wav.readUInt32LE(40), wav.length - 44)
    let peak = 0
    for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)))
    assert.ok(peak > 500 && peak < 10000)
    const part = await fetch(url, { headers: { Range: 'bytes=44-200' } })
    assert.equal(part.status, 206)
    assert.equal(part.headers.get('content-range'), 'bytes 44-200/' + wav.length)
    assert.deepEqual(Buffer.from(await part.arrayBuffer()), wav.subarray(44, 201))
    clips.push(wav.length)
  }
  assert.equal(new Set(clips).size, 3)
  const invalid = await fetch(base + '/radio/1.wav', { headers: { Range: 'bytes=99999999-' } })
  assert.equal(invalid.status, 416)
  assert.equal((await fetch(base + '/radio/4.wav')).status, 404)
})

test('leases expire and closing a single tab does not darken a second tab', async (t) => {
  const { browser, tick } = await setup(t)
  const a = browser(),
    b = browser()
  const presence = (tabId, online) => a('presence', { tabId, online })
  await b('presence', { tabId: 'b', online: true }, 403)
  await a('room', profile)
  await presence('one', true)
  await presence('two', true)
  await presence('one', false)
  assert.equal((await b('state')).online, 1)
  await presence('two', false)
  assert.equal((await b('state')).online, 0)
  await a('room', profile)
  assert.equal((await a('state')).online, 0)
  await presence('two', true)
  tick(29_000)
  assert.equal((await b('state')).online, 1)
  await presence('two', true)
  tick(30_001)
  const state = await b('state')
  assert.equal(state.online, 0)
  assert.equal(state.rooms[18].lit, false)
})

test('knocks count across sessions, with a cooldown per room and resident', async (t) => {
  const { browser, tick } = await setup(t)
  const a = browser(),
    b = browser()
  await a('room', profile)
  await b('room', profile)
  assert.equal((await a('knock', { id: 1 })).knocks, 3)
  await a('knock', { id: 1 }, 429)
  assert.equal((await b('knock', { id: 1 })).knocks, 4)
  await a('knock', { id: 2 })
  tick(5_000)
  assert.equal((await a('knock', { id: 1 })).knocks, 5)
  await b('knock', { id: 999 }, 404)
  assert.equal((await b('state')).rooms[0].knocks, 5)
})

test('only writers and the room owner may remove notes; the newest comes first', async (t) => {
  const { browser, tick } = await setup(t)
  const owner = browser(),
    writer = browser(),
    neighbor = browser(),
    other = browser()
  const { id } = await owner('room', profile)
  await writer('room', { ...profile, name: '晚风' })
  await neighbor('room', { ...profile, name: '灯火' })
  const first = await writer('notes', { id, text: '  你好  ', name: '冒充房主' })
  tick(100)
  const last = await neighbor('notes', { id, text: '晚安' })
  await writer('notes', { id, text: '太快' }, 429)
  const { notes } = await other('notes?id=' + id)
  assert.equal(notes.length, 2)
  assert.equal(notes[0].name, '灯火')
  assert.equal(notes[1].name, '晚风')
  assert.equal(notes[1].text, '你好')
  assert.equal(notes[0].createdAt - notes[1].createdAt, 100)
  assert.deepEqual(Object.keys(notes[1]).sort(), ['canDelete', 'createdAt', 'id', 'name', 'own', 'text'])
  assert.equal(notes[1].own, false)
  assert.ok(notes.every((n) => !n.canDelete))
  assert.ok((await owner('notes?id=' + id)).notes.every((n) => n.canDelete))
  await other('notes/' + last.id, null, 403, 'DELETE')
  await writer('notes/' + last.id, null, 403, 'DELETE')
  await neighbor('notes/' + last.id, null, 200, 'DELETE')
  await owner('notes/' + first.id, null, 200, 'DELETE')
  await owner('notes/' + first.id, null, 404, 'DELETE')
  assert.deepEqual((await other('notes?id=' + id)).notes, [])
})

test('02:00 in Shanghai: capture once, remain immutable and skip downtime', async (t) => {
  const { browser, tick } = await setup(t)
  const a = browser()
  await a('room', profile)
  assert.equal((await a('state')).snapshot, null)
  await a('snapshot', null, 404)
  tick(5_000)
  const before = await a('state')
  assert.equal(before.snapshot, '2026-12-12')
  await a('room', { ...profile, name: '改了名' })
  const shot = await a('snapshot?date=2026-12-12')
  assert.equal(shot.date, before.snapshot)
  assert.equal(shot.online, 1)
  assert.deepEqual(shot.rooms, before.rooms)
  tick(25 * 60 * 60 * 1000)
  assert.deepEqual(await a('snapshot'), shot)
  await a('snapshot?date=2026-12-13', null, 404)
  await a('snapshot?date=2026-13-64', null, 400)
})

test('an empty street is captured automatically without an HTTP request at 02:00', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const { browser, tick } = await setup(t)
  tick(10_000)
  t.mock.timers.tick(10_000)
  tick(60_000)
  const shot = await browser()('snapshot')
  assert.equal(shot.capturedAt, Date.parse('2026-12-12T02:00:05+08:00'))
  assert.equal(shot.online, 0)
  assert.deepEqual(shot.rooms, seeds)
})

test('cached state reflects edits, knocks, and the exact last lease expiry', async (t) => {
  const { browser, tick } = await setup(t)
  const a = browser(),
    b = browser()
  await a('room', { ...profile, tabId: 'first' })
  assert.equal((await b('state')).rooms.at(-1).name, profile.name)
  await a('room', { ...profile, name: '果子' })
  assert.equal((await b('state')).rooms.at(-1).name, '果子')
  await b('room', profile)
  await b('knock', { id: 19 })
  assert.equal((await a('state')).rooms.find((room) => room.id === 19).knocks, 1)
  tick(10_000)
  await a('presence', { tabId: 'first', online: true })
  tick(20_000)
  assert.equal((await b('state')).online, 1)
  tick(10_000)
  assert.equal((await b('state')).online, 0)
})

test('reject malformed profiles, unsupported options, bogus notes and tab ids', async (t) => {
  const { browser } = await setup(t)
  const a = browser()
  for (const bad of [
    { name: ' ' },
    { name: '人'.repeat(13) },
    { message: 'x'.repeat(49) },
    { pet: -1 },
    { avatar: 0.2 },
    { decor: null },
    { music: 4 },
    { activity: 5 },
    { layout: 3 },
    { theme: '1' },
    { theme: 6 },
    { tabId: '非法' },
    { name: '\u202eabc' },
  ])
    await a('room', { ...profile, ...bad }, 400)
  assert.equal((await a('state')).me, null)
  await a('room', { ...profile, name: '🌙'.repeat(12) })
  await a('presence', { tabId: '1', online: 1 }, 400)
  await a('knock', { id: true }, 400)
  await a('notes', { id: 1, text: '\n' }, 400)
  await a('notes', { id: 1, text: '晚'.repeat(81) }, 400)
  await a('notes', { id: 99, text: '晚安' }, 404)
  await a('notes?id=NaN', null, 400)
})

test('transport rejects oversized/malformed bodies, cross-site writes and private paths', async (t) => {
  const { base } = await setup(t)
  const post = (body, headers = {}) =>
    fetch(base + '/api/room', {
      method: 'POST',
      body,
      headers: { 'Content-Type': 'application/json', ...headers },
    })
  assert.equal((await post('{')).status, 400)
  assert.equal((await post('[]')).status, 400)
  assert.equal((await post('x'.repeat(10_000))).status, 413)
  assert.equal((await post('{}', { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await post('{}', { Origin: 'https://other.example' })).status, 403)
  assert.equal((await post('{}', { 'Sec-Fetch-Site': 'cross-site' })).status, 403)
  for (const path of ['/server.js', '/.env', '/..%2Fserver.js', '/..%5Cserver.js', '/package.json']) {
    assert.equal((await fetch(base + path)).status, 404)
  }
  const file = await fetch(base + '/server.test.js?v=1')
  assert.equal(file.status, 200)
  assert.match(file.headers.get('content-type'), /javascript/)
  assert.match(file.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  assert.equal((await fetch(base + '/api/state')).headers.get('cache-control'), 'no-store')
})

test('restart reopens the same database, retaining the archive and roles but no stale leases', async (t) => {
  // Keep the SQLite database alive while all HTTP and application connections close.
  const database = 'file:two-am-restart?mode=memory&cache=shared'
  const anchor = new DatabaseSync(database)
  t.after(() => anchor.close())
  const { browser, tick, restart } = await setup(t, { database })
  const a = browser(),
    b = browser()
  await a('room', profile)
  await b('room', profile)
  await b('knock', { id: 1 })
  await b('notes', { id: 19, text: '会记得我吗' })
  tick(5_000)
  const snapshot = await b('snapshot')
  await restart()
  const view = await a('state')
  assert.equal(view.me, 19)
  assert.equal(view.online, 0)
  assert.equal(view.rooms.length, 20)
  assert.equal((await b('state')).me, 20)
  assert.equal(view.rooms[0].knocks, 3)
  assert.deepEqual(await b('snapshot'), snapshot)
  assert.equal((await a('notes?id=19')).notes[0].canDelete, true)
  assert.equal((await b('notes?id=19')).notes[0].text, '会记得我吗')
})

test('concurrent edits keep one room per cookie; concurrent residents never lose a knock', async (t) => {
  const { browser } = await setup(t)
  const resident = browser()
  await resident('state')
  const saved = await Promise.all(Array.from({ length: 10 }, () => resident('room', profile)))
  assert.ok(saved.every((data) => data.id === 19))
  const neighbors = Array.from({ length: 20 }, browser)
  await Promise.all(neighbors.map((neighbor) => neighbor('room', profile)))
  await Promise.all(neighbors.map((neighbor) => neighbor('knock', { id: 19 })))
  const view = await resident('state')
  assert.equal(view.rooms.length, 19 + neighbors.length)
  assert.equal(view.rooms.find((room) => room.id === 19).knocks, neighbors.length)
})

test('new rooms are throttled by address across cookie jars, and the quota recovers', async (t) => {
  const { browser, tick } = await setup(t)
  for (let i = 0; i < 30; i++) await browser()('room', profile)
  await browser()('room', profile, 429)
  tick(3_600_000)
  assert.equal((await browser()('room', profile)).id, 49)
})

test('HTTPS public origin issues a Secure cookie and rejects an unexpected host', async (t) => {
  const publicOrigin = 'https://example.org'
  const { base } = await setup(t, { publicOrigin })
  const create = (origin) =>
    fetch(base + '/api/room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify(profile),
    })
  assert.equal((await create(base)).status, 403)
  const response = await create(publicOrigin)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('set-cookie'), /Secure/)
  const external = await fetch(base + '/api/state', { headers: { 'Sec-Fetch-Site': 'cross-site' } })
  assert.equal(external.headers.get('set-cookie'), null)
})
