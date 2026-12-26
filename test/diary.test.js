import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomBytes, randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { openHouse } from '../lib/house.js'
import { createHouseServer } from '../server.js'
import { seeds } from '../scripts/seeds.js'

const DAY = 86_400_000
const profile = {
  name: '窗边树',
  message: '私信里不会带出这句话',
  theme: 1,
  layout: 2,
  activity: 3,
  pet: 0,
  decor: 1,
  avatar: 1,
  music: 1,
}

function apartment(t, instant = '2026-12-12T01:59:59+08:00') {
  const file = 'file:' + randomUUID() + '?mode=memory&cache=shared'
  const db = new DatabaseSync(file)
  let house = openHouse(file, seeds)
  let time = Date.parse(instant)
  t.after(() => {
    house.close()
    db.close()
  })
  function actor(resident = true) {
    const user = randomUUID(),
      diaryKey = randomBytes(32)
    function request(path, body) {
      const [endpoint, search] = path.split('?')
      return house.handle({
        user,
        diaryKey,
        ip: 'localhost',
        measure: false,
        time,
        method: body ? 'POST' : 'GET',
        path: '/api/' + endpoint,
        query: new URLSearchParams(search),
        body,
      })
    }
    const id = resident ? request('room', profile).id : null
    return {
      id,
      request,
      get: (path) => request(path + '?expectedId=' + id),
      set: (path, data) => request(path, { expectedId: id, ...data }),
      light: (online) => request('presence', { tabId: 'main', online }),
    }
  }
  return {
    db,
    actor,
    clock: () => time,
    advance: (ms) => {
      time += ms
    },
    restart: () => {
      house.close()
      house = openHouse(file, seeds)
    },
  }
}

test('moods are opt-in and visible only while lit, with no snapshot, archive or stale consent', (t) => {
  const { actor, advance, restart } = apartment(t)
  const a = actor(),
    b = actor(),
    guest = actor(false)
  const group = (who, key) => who.get('moods').groups.find((g) => g.key === key).ids
  const empty = guest.request('moods')
  assert.equal(empty.mine, null)
  assert.deepEqual(
    empty.groups.map((x) => x.key),
    ['miss', 'work', 'linger', 'quiet', 'hope', 'rest']
  )
  assert.ok(empty.groups.every((g) => !g.ids.length))
  assert.throws(() => guest.request('moods', { mood: 'work' }), { status: 403 })
  assert.throws(() => a.set('moods', { mood: 'surprise' }), { status: 400 })
  assert.throws(() => a.request('moods', { expectedId: b.id, mood: 'work' }), { status: 409 })
  a.set('moods', { mood: 'work' })
  b.set('moods', { mood: 'work' })
  assert.deepEqual(group(guest, 'work'), [a.id, b.id])
  a.set('moods', { mood: 'rest' })
  assert.deepEqual(group(guest, 'work'), [b.id])
  assert.deepEqual(group(guest, 'rest'), [a.id])
  a.light(false)
  assert.equal(a.get('moods').mine, 'rest')
  assert.deepEqual(group(guest, 'rest'), [])
  a.light(true)
  assert.deepEqual(group(guest, 'rest'), [a.id])
  advance(1000)
  for (const path of ['state', 'snapshot']) {
    const scene = guest.request(path)
    assert.ok(scene.rooms.every((r) => !('mood' in r)))
  }
  b.set('moods', { mood: null })
  assert.equal(b.get('moods').mine, null)
  assert.deepEqual(group(guest, 'work'), [])
  advance(29_000)
  assert.deepEqual(group(guest, 'rest'), [])
  a.light(true)
  assert.deepEqual(group(guest, 'rest'), [a.id])
  restart()
  a.light(true)
  assert.deepEqual(guest.request('moods'), empty)
})

test('moods expire at Beijing midnight and respect blocks, suspension and withdrawal', (t) => {
  const { actor, advance, db } = apartment(t, '2026-12-31T23:59:59.999+08:00')
  const a = actor(),
    b = actor(),
    guest = actor(false)
  const participants = (who) => who.request('moods').groups.flatMap((g) => g.ids)
  a.set('moods', { mood: 'hope' })
  assert.deepEqual(participants(guest), [a.id])
  advance(1)
  assert.equal(a.get('moods').mine, null)
  assert.deepEqual(participants(guest), [])
  for (const who of [a, b]) who.set('moods', { mood: 'hope' })
  a.request('block', { kind: 'room', id: b.id })
  assert.deepEqual(participants(a), [a.id])
  assert.deepEqual(participants(b), [b.id])
  assert.deepEqual(participants(guest), [a.id, b.id])
  db.prepare("INSERT INTO social_hidden VALUES ('room',?)").run(a.id)
  assert.deepEqual(participants(guest), [b.id])
  assert.throws(() => a.set('moods', { mood: 'rest' }), { status: 403 })
  a.set('moods', { mood: null })
  assert.equal(a.get('moods').mine, null)
})

test('portrait counts seven local dates and visible bottles by creation without reading old text into responses', (t) => {
  const { actor, advance, db } = apartment(t, '2026-12-25T23:59:59.999+08:00')
  const a = actor(),
    b = actor()
  const old = a.request('bottles', { text: '时间窗外' })
  advance(1)
  b.request('bottles/reply', { id: old.id, text: '旧瓶今天收到回信' })
  const incoming = b.request('bottles', { text: '边界上的漂流瓶' })
  a.request('bottles/reply', { id: incoming.id, text: '已收下' })
  a.request('event', { event: 'visit' })
  advance(6 * DAY)
  a.request('event', { event: 'visit' })
  a.request('event', { event: 'visit' })
  b.light(true)
  const sent = a.request('bottles', { text: '刚寄出的信' })
  b.request('bottles/reply', { id: sent.id, text: '回信' })
  b.request('bottles/star', { id: sent.id })
  advance(10_000)
  b.light(false)
  assert.equal(a.request('bottles', { text: '漂流中' }).delivered, false)
  const report = () => a.get('portrait')
  const empty = {
    from: '2026-12-26',
    to: '2027-01-01',
    days: 2,
    sent: 0,
    received: 0,
    replies: 0,
    answered: 0,
    stars: 0,
  }
  assert.deepEqual(report(), { ...empty, sent: 2, received: 1, replies: 1, answered: 1, stars: 1 })
  db.prepare("INSERT INTO social_hidden VALUES ('bottle',?)").run(incoming.id)
  assert.deepEqual(report(), { ...empty, sent: 2, answered: 1, stars: 1 })
  a.request('block', { kind: 'room', id: b.id })
  assert.deepEqual(report(), { ...empty, sent: 1 })
  assert.equal(b.get('portrait').sent, 0)
  advance(7 * DAY)
  assert.deepEqual(report(), { ...empty, from: '2027-01-02', to: '2027-01-08', days: 0 })
})

test('private endpoints require the exact current identity and disclose no third-party data', (t) => {
  const { actor, advance } = apartment(t)
  const a = actor(),
    b = actor(),
    guest = actor(false)
  for (const path of ['portrait', 'future']) {
    assert.throws(() => guest.request(path), { status: 403 })
    assert.throws(() => a.request(path), { status: 409 })
    assert.throws(() => b.request(path + '?expectedId=' + a.id), { status: 409 })
    assert.throws(() => guest.request(path + '?expectedId=' + a.id), { status: 409 })
  }
  for (const path of ['future', 'future/open', 'moods']) {
    assert.throws(() => a.request(path, { expectedId: String(a.id) }), { status: 409 })
    assert.throws(() => a.request(path, { expectedId: b.id }), { status: 409 })
  }
  const { id } = a.set('future', { days: 7, text: '给未来的我' })
  assert.throws(() => b.set('future/open', { id }), { status: 404 })
  assert.throws(() => a.set('future/open', { id: 1.2 }), { status: 400 })
  advance(7 * DAY)
  assert.equal(b.get('state').due, 0)
  assert.equal(guest.get('state').due, 0)
  assert.deepEqual(b.get('future'), { letters: [] })
  assert.throws(() => b.set('future/open', { id }), { status: 404 })
  assert.throws(() => a.request('future/open'), { status: 405 })
  assert.throws(() => a.set('portrait', {}), { status: 405 })
})

test('future mail accepts 500 Unicode characters including line breaks, opens at the exact deadline and supports re-reading after restart', (t) => {
  const { actor, advance, clock, restart } = apartment(t)
  const a = actor()
  const text = '🌙'.repeat(498) + '\n夜'
  const createdAt = clock()
  for (const invalid of [
    '',
    ' \t\n ',
    '\u200b',
    '\u202a控制符',
    '\ud800',
    '中\u0000文',
    text + '！',
    null,
  ]) {
    assert.throws(() => a.set('future', { text: invalid, days: 7 }), { status: 400 })
  }
  for (const days of [0, '7', 6, 366, 1.5, null]) {
    assert.throws(() => a.set('future', { text, days }), { status: 400 })
  }
  assert.throws(() => a.set('future', { text, days: 7, clientId: '非法' }), { status: 400 })
  const schedule = [7, 30, 365].map((days) => {
    const letter = a.set('future', { text: text.replace('\n', '\r\n'), days, opensAt: 0, read: true })
    assert.equal(letter.opensAt, createdAt + days * DAY)
    return { ...letter, days }
  })
  assert.deepEqual(
    a.get('future').letters,
    schedule.map((item) => ({ ...item, createdAt, read: false, ready: false }))
  )
  advance(1000)
  assert.doesNotMatch(JSON.stringify(a.request('snapshot')), /🌙/)
  restart()
  for (const { id, opensAt } of schedule) {
    advance(opensAt - clock() - 1)
    assert.equal(a.get('state').due, 0)
    assert.throws(() => a.set('future/open', { id, now: opensAt }), { status: 403 })
    advance(1)
    assert.equal(a.get('state').due, 1)
    assert.equal(a.get('future').letters[0].ready, true)
    const letter = a.set('future/open', { id })
    assert.deepEqual(letter, { id, createdAt, opensAt, text })
    assert.equal(a.get('state').due, 0)
    restart()
    assert.deepEqual(a.set('future/open', { id }), letter)
    assert.equal(a.get('future').letters.find((x) => x.id === id).read, true)
  }
})

test('future mail deduplicates retries across midnight and restarts while enforcing per-room daily and pending limits', (t) => {
  const { actor, advance, restart } = apartment(t, '2026-12-31T23:59:59.999+08:00')
  const a = actor(),
    b = actor()
  const data = { text: '在海边碰面', days: 7, clientId: 'stable-1' }
  const first = a.set('future', data)
  assert.notEqual(b.set('future', data).id, first.id)
  const more = () => a.set('future', { text: '一封新信', days: 365 })
  more()
  more()
  assert.throws(more, { status: 429 })
  assert.deepEqual(a.set('future', data), first)
  assert.throws(() => a.set('future', { ...data, text: '不同正文' }), { status: 409 })
  assert.throws(() => a.set('future', { ...data, days: 30 }), { status: 409 })
  restart()
  advance(1)
  assert.deepEqual(a.set('future', data), first)
  assert.equal(a.get('future').letters.length, 3)
  for (let i = 0; i < 9; i++) {
    more()
    more()
    more()
    advance(DAY)
  }
  assert.throws(more, { status: 429 })
  assert.equal(a.get('state').due, 1)
  a.set('future/open', { id: first.id })
  more()
  assert.equal(a.get('future').letters.length, 31)
})

test('database contains randomized ciphertext, with owner, id and deadline authenticated before marking read', (t) => {
  const { db, actor, advance } = apartment(t)
  const a = actor(),
    b = actor()
  const text = '这个秘密只有我知道。'
  const data = { text, days: 7 }
  const first = a.set('future', data)
  const second = a.set('future', data)
  const foreign = b.set('future', data)
  const fetchPayload = (id) => db.prepare('SELECT payload FROM future_letters WHERE id=?').get(id).payload
  const raw = fetchPayload(first.id)
  assert.notDeepEqual(raw, fetchPayload(second.id))
  assert.equal(Buffer.from(raw).includes(Buffer.from(text)), false)
  const opens = db.prepare('UPDATE future_letters SET opensAt=? WHERE id=?')
  opens.run(first.opensAt - 1, first.id)
  advance(7 * DAY - 1)
  assert.throws(() => a.set('future/open', { id: first.id }), { status: 503 })
  advance(1)
  opens.run(first.opensAt, first.id)
  const swap = db.prepare('UPDATE future_letters SET payload=? WHERE id=?')
  for (const replacement of [fetchPayload(second.id), fetchPayload(foreign.id), raw.subarray(0, 28)]) {
    swap.run(replacement, first.id)
    assert.throws(() => a.set('future/open', { id: first.id }), { status: 503 })
    assert.equal(a.get('state').due, 2)
  }
  swap.run(raw, first.id)
  assert.equal(a.set('future/open', { id: first.id }).text, text)
})

test('sealing via HTTP renews the original Cookie for year-long letters and simultaneous retries create only one', async (t) => {
  let time = Date.parse('2026-12-12T00:00:00+08:00')
  const server = createHouseServer({ database: ':memory:', seeds, now: () => time })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    server.closeAllConnections()
  })
  const origin = 'http://127.0.0.1:' + server.address().port
  const request = (path, body, cookie = '') =>
    fetch(origin + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
  const joined = await request('room', profile)
  const { id: expectedId } = await joined.json()
  const cookie = joined.headers.get('set-cookie').split(';')[0]
  const data = { expectedId, text: '一年后，等你。', clientId: randomUUID(), days: 365 }
  const responses = await Promise.all(Array.from({ length: 5 }, () => request('future', data, cookie)))
  for (const response of responses) {
    assert.equal(response.status, 200)
    const token = response.headers.get('set-cookie')
    assert.equal(token.split(';')[0], cookie)
    assert.match(token, /Max-Age=34560000; HttpOnly; SameSite=Strict/)
  }
  const receipts = await Promise.all(responses.map((r) => r.json()))
  assert.ok(receipts.every((r) => r.id === receipts[0].id))
  const { letters } = await (await request('future?expectedId=' + expectedId, null, cookie)).json()
  assert.equal(letters.length, 1)
  const { id } = receipts[0]
  time += 365 * DAY
  const opened = await request('future/open', { expectedId, id }, cookie)
  assert.equal(opened.headers.get('cache-control'), 'no-store')
  assert.equal((await opened.json()).text, data.text)
})
