import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { openHouse, RequestError } from '../lib/house.js'
import { moderate } from '../scripts/moderate.js'
import { createHouseServer } from '../server.js'
import { seeds } from '../scripts/seeds.js'

const profile = {
  name: '窗前的人',
  message: '',
  theme: 0,
  layout: 1,
  avatar: 2,
  music: 1,
  pet: 0,
  activity: 0,
  decor: 1,
}
const night = '2026-12-12'
const day = 86_400_000
function setup(t, start = '2026-12-12T23:59:59.999+08:00', prepare) {
  const filename = 'file:' + randomUUID() + '?mode=memory&cache=shared'
  const db = new DatabaseSync(filename)
  prepare?.(db)
  let house = openHouse(filename, seeds)
  let time = Date.parse(start)
  t.after(() => {
    house.close()
    db.close()
  })
  function person(user, join = true) {
    function api(name, body, method = body ? 'POST' : 'GET') {
      const [path, params] = name.split('?')
      return house.handle({
        method, path: '/api/' + path, query: new URLSearchParams(params),
        body, user: 'private-' + user, ip: 'local', time,
      })
    }
    const expectedId = join ? api('room', profile).id : null
    const read = () => api('porch' + (join ? '?expectedId=' + expectedId : ''))
    const write = (action, args) =>
      api('porch/' + action, { expectedId, night: read().night, ...args })
    return {
      id: expectedId, api, read, write,
      post: (kind, text) => write('post', { kind, text }).mine[kind],
      pick: (kind) => write('pick', { kind })[kind],
      thank: (kind, id) => write('thank', { kind, id }),
      report: (kind, id) => api('report', { expectedId, kind, id }),
      block: (kind, id) => api('block', { expectedId, kind, id }),
    }
  }
  return {
    db, person,
    review: (...args) => moderate(db, args, time),
    advance(ms) { time += ms },
    restart() {
      house.close()
      house = openHouse(filename, seeds)
    },
  }
}

function denied(code, action) {
  assert.throws(action, (e) => e instanceof RequestError && e.status === code)
}

test('personal actions require the current owner and night, anonymous views contain only the topic', (t) => {
  const { person } = setup(t)
  const a = person('a'), b = person('b'), guest = person('g', false)
  const { id } = a.post('radio', '今夜的歌')
  assert.equal(guest.read().night, night)
  assert.deepEqual(guest.read(), a.api('porch'))
  assert.doesNotMatch(JSON.stringify(guest.read()), /今夜的歌|private-|窗前的人/)
  denied(403, () => guest.pick('lamp'))
  denied(409, () => b.api('porch?expectedId=' + a.id))
  for (const path of ['post', 'pick', 'thank', 'read']) {
    const body = { kind: 'radio', text: '另一人的草稿', ids: [], id, night, expectedId: a.id }
    denied(409, () => b.api('porch/' + path, body))
    denied(409, () => a.api('porch/' + path, { ...body, night: undefined }))
    denied(409, () => a.api('porch/' + path, { ...body, expectedId: undefined }))
    denied(405, () => b.api('porch/' + path))
  }
  for (const action of ['report', 'block']) {
    denied(409, () => b.api(action, { kind: 'radio', id }))
    denied(409, () => b.api(action, { kind: 'radio', id, expectedId: a.id }))
  }
  for (const kind of [0, '', 'note', {}, null]) denied(400, () => a.pick(kind))
  for (const text of ['', {}, ' ', '\u200b', 'x\u202e', '月'.repeat(81)])
    denied(400, () => b.post('lamp', text))
  assert.equal(b.post('lamp', '🌝'.repeat(80)).text.length, 160)
  assert.equal(a.pick('radio'), null)
  assert.equal(b.read().radio, null)
  denied(404, () => b.thank('radio', id))
})

test('a 06:00 cutover never republishes a lost response or reopens an expired thanks', (t) => {
  const { person, advance, restart } = setup(t)
  const a = person('a'), b = person('b'), c = person('c')
  const topic = a.read().topic
  const lamp = a.post('lamp', '等下一位')
  const radio = a.post('radio', '再听一遍')
  advance(1)
  assert.equal(b.read().night, night)
  assert.equal(c.read().topic, topic)
  restart()
  assert.deepEqual(a.post('lamp', '等下一位'), lamp)
  denied(409, () => a.post('lamp', '不同的内容'))
  advance(6 * 3_600_000 - 1)
  assert.equal(b.pick('radio').id, radio.id)
  assert.equal(b.pick('lamp').id, lamp.id)
  b.thank('lamp', lamp.id)
  b.thank('lamp', lamp.id)
  assert.equal(a.read().unread, 1)
  advance(1)
  assert.equal(a.read().night, '2026-12-13')
  assert.notEqual(a.read().topic, topic)
  assert.deepEqual(a.read().mine, { lamp: null, radio: null })
  assert.equal(b.read().lamp, null)
  assert.equal(b.pick('radio'), null)
  denied(409, () => a.write('post', { night, kind: 'lamp', text: '等下一位' }))
  denied(409, () => b.write('thank', { night, kind: 'radio', id: radio.id }))
  denied(404, () => b.thank('radio', radio.id))
  assert.equal(c.pick('lamp'), null)
  assert.equal(a.read().unread, 1)
  assert.notEqual(a.post('lamp', '新的一夜').id, lamp.id)
})

test('unclaimed lamps cross nights for exactly 168 hours; oldest available wins', (t) => {
  const { person, advance, restart } = setup(t)
  const a = person('a'), b = person('b'), c = person('c')
  const first = a.post('lamp', '旧灯')
  assert.equal(a.pick('lamp'), null)
  b.post('lamp', '同时点亮的第二盏')
  advance(day)
  const third = a.post('lamp', '新灯')
  restart()
  advance(6 * day - 1)
  assert.equal(c.pick('lamp').id, first.id)
  assert.equal(c.pick('lamp').id, first.id)
  advance(1)
  assert.equal(person('d').pick('lamp').id, third.id)
  assert.equal(person('e').pick('lamp'), null)
  assert.equal(c.read().lamp.id, first.id)
})

test('ten independent HTTP sessions racing to take one lamp receive just one copy', async (t) => {
  const now = () => Date.parse('2026-12-12T22:00:00+08:00')
  const server = createHouseServer({ database: ':memory:', seeds, now })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const base = 'http://127.0.0.1:' + server.address().port + '/api/'
  async function resident() {
    let cookie = '', expectedId
    async function post(path, body) {
      const res = await fetch(base + path, {
        method: 'POST',
        headers: { Cookie: cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      assert.equal(res.status, 200)
      if (!cookie) cookie = res.headers.get('set-cookie').split(';')[0]
      return res.json()
    }
    expectedId = (await post('room', profile)).id
    return (action, args) => post('porch/' + action, { kind: 'lamp', expectedId, night, ...args })
  }
  const author = await resident()
  const sends = await Promise.all(Array.from({ length: 5 }, () => author('post', { text: '晚安' })))
  assert.equal(new Set(sends.map((s) => s.mine.lamp.id)).size, 1)
  const readers = await Promise.all(Array.from({ length: 10 }, resident))
  const results = await Promise.all(readers.map((r) => r('pick')))
  assert.equal(results.filter((r) => r.lamp).length, 1)
  const index = results.findIndex((r) => r.lamp)
  const { id } = results[index].lamp
  assert.equal((await readers[index]('pick')).lamp.id, id)
  await Promise.all(Array.from({ length: 4 }, () => readers[index]('thank', { id })))
  assert.equal((await author('pick')).unread, 1)
  assert.doesNotMatch(JSON.stringify(results), /窗前的人|reader|author|owner|room|twoam/)
})

test('radio cycles through unseen broadcasts, remembers thanks and limits rapid tuning', (t) => {
  const { person, advance, restart } = setup(t)
  const a = person('a'), b = person('b'), c = person('c')
  const one = a.post('radio', '第一首'), two = b.post('radio', '第二首')
  c.post('radio', '不收听自己')
  const first = c.pick('radio')
  const second = c.pick('radio')
  assert.deepEqual(new Set([first.id, second.id]), new Set([one.id, two.id]))
  assert.equal(c.thank('radio', first.id).radio.id, second.id)
  restart()
  assert.equal(c.read().radio.id, second.id)
  assert.equal(c.pick('radio').thanked, true)
  c.thank('radio', first.id)
  assert.equal(a.read().unread + b.read().unread, 1)
  for (let n = 1; n < 30; n++) c.pick('radio')
  denied(429, () => c.pick('radio'))
  advance(60_000)
  assert.ok(c.pick('radio'))
})

test('only actual readers can report anonymous content; moderation is reversible and suppresses echoes', (t) => {
  const { person, review, restart, advance } = setup(t)
  const a = person('a'), b = person('b'), c = person('c')
  for (const kind of ['lamp', 'radio']) {
    const { id, text } = a.post(kind, '一段匿名的话')
    b.pick(kind)
    for (const stranger of [a, c]) {
      denied(404, () => stranger.report(kind, id))
      denied(404, () => stranger.block(kind, id))
      denied(404, () => stranger.thank(kind, id))
    }
    denied(404, () => b.report(kind === 'lamp' ? 'radio' : 'lamp', id))
    b.thank(kind, id)
    b.report(kind, id)
    b.report(kind, id)
    const { reports } = review('list')
    assert.equal(reports.length, 1)
    const ticket = String(reports[0].id)
    assert.deepEqual({ ...review('show', ticket).currentContent }, { text })
    assert.equal(b.read()[kind].thanked, true)
    review('hide', ticket)
    restart()
    assert.equal(b.read()[kind], null)
    assert.equal(a.read().mine[kind], null)
    assert.equal(c.pick(kind), null)
    denied(404, () => b.thank(kind, id))
    assert.equal(a.read().echoes.some((e) => e.kind === kind), false)
    review('restore', ticket)
    assert.equal(b.read()[kind].text, text)
    assert.equal(a.read().echoes.some((e) => e.kind === kind), true)
  }
  const { id } = b.read().radio
  advance(day)
  b.report('radio', id)
  assert.equal(review('list').reports[0].target, id)
})

test('reciprocal blocks and room suspensions hide current posts, future deliveries and thanks', (t) => {
  const { person, review, restart, advance } = setup(t)
  const a = person('a'), b = person('b'), c = person('c')
  const lamp = a.post('lamp', '晚安')
  a.post('radio', '静静听')
  b.pick('lamp')
  b.thank('lamp', lamp.id)
  b.pick('radio')
  b.block('lamp', lamp.id)
  restart()
  assert.equal(a.api('state').echoes, 0)
  assert.equal(b.read().radio, null)
  assert.equal(b.read().lamp, null)
  assert.equal(b.pick('radio'), null)
  b.post('radio', '另一边')
  assert.equal(a.pick('radio'), null)
  const block = b.api('blocks').blocks[0]
  assert.match(block.label, /^留灯/)
  b.api('unblock', { id: block.id })
  assert.equal(a.api('state').echoes, 1)
  c.report('room', a.id)
  review('hide', '1')
  denied(403, () => a.read())
  assert.equal(a.api('state').echoes, 0)
  assert.equal(b.read().radio, null)
  assert.equal(b.read().lamp, null)
  review('restore', '1')
  assert.equal(a.api('state').echoes, 1)
  b.block('radio', b.read().radio.id)
  advance(day)
  b.post('lamp', '未领取')
  assert.equal(a.pick('lamp'), null)
  assert.equal(c.pick('lamp').text, '未领取')
})

test('echo IDs survive same-millisecond races without acknowledging new items or original inboxes', (t) => {
  const { person, restart, review } = setup(t)
  const a = person('a'), b = person('b'), guest = person('g', false)
  a.api('notes', { id: a.id, text: '自己写的便签' })
  denied(403, () => guest.api('notes', { id: a.id, text: '访客便签' }))
  denied(403, () => guest.api('knock', { id: a.id }))
  b.api('notes', { id: 1, text: '给示例房的便签' })
  assert.equal(a.api('state').echoes, 0)
  const note = b.api('notes', { id: a.id, text: '正文不进入回音' })
  const { id } = a.api('bottles', { text: '我的来信' })
  assert.deepEqual(b.read().echoes.map((e) => e.kind), ['bottle'])
  b.api('bottles/star', { id })
  const first = a.read()
  assert.deepEqual(first.echoes.map((e) => e.kind), ['star', 'note'])
  assert.doesNotMatch(JSON.stringify(first.echoes), /private-|窗前的人|正文|我的来信|actor|target|user/)
  const ids = first.echoes.map((e) => e.id)
  b.api('bottles/reply', { id, text: '写在同一毫秒' })
  b.write('read', { ids })
  assert.equal(a.read().unread, 3)
  restart()
  assert.equal(a.write('read', { ids }).unread, 1)
  assert.equal(a.write('read', { ids }).unread, 1)
  assert.equal(a.read().echoes[0].kind, 'reply')
  assert.equal(a.api('state').bottles, 1)
  a.api('bottles/read', {})
  assert.equal(a.api('state').echoes, 1)
  a.report('bottle', id)
  review('hide', '1')
  assert.equal(a.api('state').echoes, 0)
  assert.equal(b.read().echoes.length, 0)
  a.api('notes/' + note.id, null, 'DELETE')
  assert.deepEqual(a.read().echoes, [])
  review('restore', '1')
  assert.equal(a.read().unread, 1)
  for (const bad of [1, ['1'], [0], [null], Array(51).fill(1)])
    denied(400, () => a.write('read', { ids: bad }))
})

test('echo filtering precedes paging; marking the first 50 never loses older or hidden items', (t) => {
  const { person, advance } = setup(t)
  const a = person('a'), b = person('b'), c = person('c')
  for (let n = 0; n < 51; n++) {
    b.api('notes', { id: a.id, text: '第' + n + '条' })
    advance(3_100)
  }
  c.api('notes', { id: a.id, text: '先屏蔽' })
  const hidden = a.read().echoes[0].id
  a.block('room', c.id)
  const view = a.read()
  assert.equal(view.unread, 51)
  assert.equal(view.echoes.length, 50)
  assert.equal(a.write('read', { ids: [hidden] }).unread, 51)
  const more = a.write('read', { ids: view.echoes.map((e) => e.id) })
  assert.equal(more.unread, 1)
  assert.equal(more.echoes[0].read, false)
  a.api('unblock', { id: a.api('blocks').blocks[0].id })
  assert.equal(a.api('state').echoes, 2)
})

test('upgrade the v3 report constraint once with pending, reviewed and skipped IDs intact', (t) => {
  const { person, db, restart, review } = setup(t, undefined, (db) => {
    db.exec(`
      CREATE TABLE social_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL CHECK(kind IN ('room','note','bottle')),
        target INTEGER NOT NULL, reporter TEXT NOT NULL, reason TEXT NOT NULL,
        createdAt INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', reviewedAt INTEGER
      ) STRICT;
      CREATE UNIQUE INDEX reports_pending ON social_reports(kind,target,reporter) WHERE status='pending';
      INSERT INTO social_reports VALUES(3,'note',1,'legacy','已复核',10,'dismissed',12);
      INSERT INTO social_reports VALUES(6,'room',1,'legacy','在等待',20,'pending',NULL);
      INSERT OR IGNORE INTO social_reports VALUES(NULL,'room',1,'legacy','重复',22,'pending',NULL);
    `)
  })
  const a = person('a'), b = person('b')
  const { id } = a.post('lamp', '为你留灯')
  b.pick('lamp')
  b.report('lamp', id)
  restart()
  assert.deepEqual(review('list', 'all').reports.map((r) => r.id), [8, 6, 3])
  assert.equal(review('show', '3').reviewedAt, 12)
  assert.equal(review('show', '6').reason, '在等待')
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  assert.equal(db.prepare('PRAGMA quick_check').get().quick_check, 'ok')
  assert.equal(db.prepare("SELECT name FROM sqlite_schema WHERE name='social_reports_v3'").get(), undefined)
})
