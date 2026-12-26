import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { openHouse, RequestError } from '../lib/house.js'
import { moderate } from '../scripts/moderate.js'
import { createHouseServer } from '../server.js'

const profile = {
  name: '匿名住户',
  message: '看海',
  theme: 0,
  layout: 1,
  avatar: 2,
  music: 1,
  pet: 0,
  activity: 0,
  decor: 1,
}
const seeds = [{ id: 1, ...profile, lit: true, demo: true, knocks: 0 }]

function setup(t, start = '2026-12-12T01:59:50+08:00') {
  let time = Date.parse(start)
  const filename = 'file:' + randomUUID() + '?mode=memory&cache=shared'
  const admin = new DatabaseSync(filename)
  let app = openHouse(filename, seeds)
  t.after(() => {
    app.close()
    admin.close()
  })
  function person(identity) {
    return (endpoint, body, method = body ? 'POST' : 'GET') => {
      const [path, params] = endpoint.split('?')
      return app.handle({
        method,
        path: '/api/' + path,
        body,
        user: 'secret-' + identity,
        ip: 'test',
        query: new URLSearchParams(params),
        time,
      })
    }
  }
  return {
    a: person('a'),
    b: person('b'),
    c: person('c'),
    guest: person('guest'),
    admin,
    advance: (n) => {
      time += n
    },
    review: (...args) => moderate(admin, args, time),
    restart: () => {
      app.close()
      app = openHouse(filename, seeds)
    },
  }
}
function rejected(status, fn) {
  assert.throws(fn, (error) => error instanceof RequestError && error.status === status)
}

test('ten HTTP clients competing for one waiting letter receive exactly one copy', async (t) => {
  const server = createHouseServer({ database: ':memory:', seeds })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const url = 'http://127.0.0.1:' + server.address().port + '/api/'
  async function join() {
    const state = await fetch(url + 'state')
    const cookie = state.headers.get('set-cookie').split(';')[0]
    await state.json()
    async function post(path, body) {
      const res = await fetch(url + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify(body),
      })
      assert.equal(res.status, 200)
      return res.json()
    }
    await post('room', profile)
    return post
  }
  const sender = await join()
  const { id, delivered } = await sender('bottles', { text: '只有一封' })
  assert.equal(delivered, false)
  const visitors = await Promise.all(Array.from({ length: 10 }, join))
  const results = await Promise.all(visitors.map((post) => post('bottles/pick', {})))
  assert.deepEqual(
    results.filter((r) => r.id !== null),
    [{ id }]
  )
})

test('queue excludes own bottles, sleeping residents and examples; a pending letter can be picked only once', (t) => {
  const { a, b, c, guest, restart } = setup(t)
  rejected(403, () => guest('bottles'))
  rejected(403, () => guest('bottles/pick', {}))
  a('room', profile)
  b('room', profile)
  b('presence', { tabId: 'b', online: false })
  const { id, delivered } = a('bottles', { text: '有人醒着吗？' })
  assert.equal(delivered, false)
  assert.equal(a('bottles/pick', {}).id, null)
  restart()
  c('room', profile)
  assert.equal(c('bottles/pick', {}).id, id)
  assert.equal(b('bottles/pick', {}).id, null)
  assert.equal(a('bottles').sent[0].delivered, true)
  assert.equal(c('state').bottles, 1)
  assert.equal(c('bottles').received[0].text, '有人醒着吗？')
  assert.deepEqual(b('bottles'), { sent: [], received: [], unread: 0 })
})

test('only the recipient replies and stars once; read flags belong to one party and no identity escapes', (t) => {
  const { a, b, c, restart } = setup(t)
  a('room', profile)
  b('room', { ...profile, name: '不会出现在瓶子里的名字' })
  const { id, delivered } = a('bottles', { text: '晚安' })
  assert.equal(delivered, true)
  c('room', profile)
  assert.equal(c('state').bottles, 0)
  assert.equal(b('bottles').unread, 1)
  for (const who of [a, c]) {
    rejected(404, () => who('bottles/reply', { id, text: '猜到编号也不能回信' }))
    rejected(404, () => who('bottles/star', { id }))
    rejected(404, () => who('report', { kind: 'bottle', id }))
    rejected(404, () => who('block', { kind: 'bottle', id }))
  }
  b('bottles/read', {})
  assert.equal(b('state').bottles, 0)
  b('bottles/star', { id })
  b('bottles/reply', { id, text: '明天见' })
  rejected(409, () => b('bottles/reply', { id, text: '重复' }))
  rejected(409, () => b('bottles/star', { id }))
  assert.equal(a('state').bottles, 1)
  restart()
  const result = a('bottles')
  const message = result.sent[0]
  assert.equal(message.reply, '明天见')
  assert.equal(message.starred, true)
  assert.equal(message.unread, true)
  assert.doesNotMatch(JSON.stringify(result), /secret-|名字|room|sender|recipient/)
  a('bottles/read', {})
  assert.equal(a('bottles').unread, 0)
})

test('read markers are scoped to the current user and the visible tab, with a 50-item ceiling', (t) => {
  const { a, b, c } = setup(t)
  a('room', profile)
  b('room', profile)
  const first = a('bottles', { text: '第一封' }).id
  const second = b('bottles', { text: '第二封' }).id
  a('bottles/star', { id: second })
  c('room', profile)
  c('bottles/read', { ids: [first, second] })
  b('bottles/read', { ids: [] })
  assert.equal(b('state').bottles, 2)
  for (const ids of [null, '1', [0], ['2'], Array(51).fill(first)])
    rejected(400, () => b('bottles/read', { ids }))
  b('bottles/read', { ids: [first] })
  const visible = b('bottles')
  assert.equal(visible.received[0].unread, false)
  assert.equal(visible.sent[0].unread, true)
  assert.equal(visible.unread, 1)
  b('bottles/read', { ids: [second] })
  assert.equal(b('state').bottles, 0)
  a('bottles/reply', { id: second, text: '送星后再回信' })
  assert.equal(b('state').bottles, 1)
  b('bottles/read', {})
  assert.equal(b('state').bottles, 0)
})

test('bottles reject invalid input, enforce a local-day allowance across restart and restore it at midnight', (t) => {
  const { a, b, advance, restart } = setup(t, '2026-12-12T23:58:20+08:00')
  a('room', profile)
  b('room', profile)
  for (const text of ['', {}, '\u200b', 'a\u202e', '🌝'.repeat(121)])
    rejected(400, () => a('bottles', { text }))
  const { id } = a('bottles', { text: '🌝'.repeat(120) })
  rejected(400, () => b('bottles/reply', { id, text: ' ' }))
  rejected(400, () => b('bottles/star', { id: String(id) }))
  rejected(429, () => a('bottles', { text: '太快了' }))
  for (let n = 1; n <= 9; n++) {
    advance(10_000)
    a('bottles', { text: '第' + (n + 1) + '封' })
  }
  restart()
  rejected(429, () => a('bottles', { text: '超额' }))
  advance(10_000)
  assert.equal(a('bottles', { text: '新的一天' }).delivered, false)
})

test('blocking a letter prevents reciprocal discovery, old snapshots, inbox signals and future delivery', (t) => {
  const { a, b, c, advance, restart } = setup(t)
  const left = a('room', profile).id,
    right = b('room', profile).id
  const { id } = a('bottles', { text: '你好' })
  const note = a('notes', { id: right, text: '来自邻居' })
  assert.equal(b('state').inbox, note.id)
  advance(10_000)
  assert.equal(a('snapshot').rooms.length, 3)
  b('block', { kind: 'bottle', id })
  assert.equal(b('state').inbox, 0)
  assert.deepEqual(b('notes?id=' + right).notes, [])
  assert.equal(
    a('state').rooms.some((r) => r.id === right),
    false
  )
  assert.equal(
    b('state').rooms.some((r) => r.id === left),
    false
  )
  assert.equal(a('snapshot').rooms.length, 2)
  assert.equal(a('bottles').sent.length, 0)
  assert.equal(b('state').bottles, 0)
  rejected(404, () => b('bottles/star', { id }))
  rejected(404, () => b('notes?id=' + left))
  rejected(404, () => a('notes', { id: right, text: '不能接触' }))
  rejected(404, () => a('knock', { id: right }))
  const waiting = a('bottles', { text: '等人捞' })
  assert.equal(waiting.delivered, false)
  assert.equal(b('bottles/pick', {}).id, null)
  c('room', profile)
  assert.equal(c('bottles/pick', {}).id, waiting.id)
  restart()
  const { blocks } = b('blocks')
  assert.equal(blocks.length, 1)
  assert.doesNotMatch(JSON.stringify(blocks), /secret-|名字|sender|recipient/)
  rejected(404, () => a('unblock', { id: blocks[0].id }))
  b('unblock', { id: blocks[0].id })
  assert.equal(b('state').inbox, note.id)
  assert.equal(b('state').bottles, 1)
  assert.equal(a('snapshot').rooms.length, 3)
})

test('legacy anonymous authors can be blocked, and filtered rows never consume the 50 visible slots', (t) => {
  const { a, b, guest, admin, restart } = setup(t)
  const owner = a('room', profile).id
  b('room', profile)
  const first = b('notes', { id: owner, text: '这条要保留' })
  const legacy = admin.prepare('INSERT INTO notes(room,author,name,text,createdAt) VALUES(?,?,?,?,?)')
  for (let n = 0; n < 51; n++) legacy.run(owner, 'secret-guest', '夜游客', '这条不显示', n)
  restart()
  const page = a('notes?id=' + owner).notes
  assert.equal(page.length, 50)
  const latest = page[0]
  assert.equal(latest.name, '夜游客')
  assert.equal(guest('notes?id=' + owner).notes[0].canDelete, true)
  a('block', { kind: 'note', id: latest.id })
  assert.equal(a('state').inbox, first.id)
  const notes = a('notes?id=' + owner).notes
  assert.equal(notes.length, 1)
  assert.equal(notes[0].text, '这条要保留')
  assert.equal(notes[0].canDelete, true)
  assert.equal(notes[0].own, false)
  rejected(403, () => guest('knock', { id: owner }))
  guest('room', profile)
  rejected(404, () => guest('knock', { id: owner }))
  a('notes/' + first.id, null, 'DELETE')
  assert.equal(a('state').inbox, 0)
})

test('reading a star cannot acknowledge a later unseen reply on the same letter', (t) => {
  // Hold the clock fixed. All changes occur in the same millisecond.
  const { a, b } = setup(t)
  const sender = a('room', profile).id
  b('room', profile)
  const { id } = a('bottles', { text: '第一封', expectedId: sender })
  const next = b('bottles', { text: '另一个瓶子' }).id
  b('bottles/star', { id })
  const displayed = a('bottles')
  assert.equal(displayed.unread, 2)
  const versions = { [id]: displayed.sent[0].version, [next]: displayed.received[0].version }
  assert.equal(versions[id], 3)
  assert.equal(versions[next], 1)
  b('bottles/reply', { id, text: '刚刚写完的回信' })
  const result = a('bottles/read', { ids: [id, next], versions, expectedId: sender })
  assert.deepEqual(result, { ok: true, unread: 1 })
  const updated = a('bottles')
  assert.equal(updated.received[0].unread, false)
  assert.equal(updated.sent[0].unread, true)
  assert.equal(updated.sent[0].version, 7)
  assert.equal(a('state').bottles, 1)
  for (const wrong of [null, [], {}, { [id]: -1 }, { [id]: '7' }, { [id]: 8 }]) {
    rejected(400, () => a('bottles/read', { ids: [id], versions: wrong }))
  }
  rejected(400, () => a('bottles/read', { versions }))
  assert.equal(a('state').bottles, 1)
  assert.equal(a('bottles/read', { ids: [id], versions: { [id]: updated.sent[0].version } }).unread, 0)
})

test('a draft or action from an earlier identity cannot write as the new owner', (t) => {
  const { a, b, guest } = setup(t)
  const expectedId = a('room', profile).id
  const actual = b('room', profile).id
  const { id } = a('bottles', { text: '一封来信', expectedId })
  for (const path of ['bottles', 'bottles/read', 'bottles/pick', 'bottles/reply', 'bottles/star']) {
    for (const person of [b, guest]) {
      rejected(409, () => person(path, { expectedId, id, text: '旧草稿' }))
    }
  }
  assert.equal(b('state').bottles, 1)
  assert.equal(b('bottles').sent.length, 0)
  assert.equal(a('bottles').sent[0].reply, null)
  assert.equal(a('bottles').sent[0].starred, false)
  b('bottles/reply', { id, text: '新身份的回信', expectedId: actual })
  assert.equal(a('bottles').sent[0].version, 5)
})

test('local review is actionable, reversible and does not impose a global ban merely from a report', (t) => {
  const { a, b, c, guest, review, restart } = setup(t)
  const left = a('room', profile).id,
    right = b('room', profile).id
  const bottle = a('bottles', { text: '可以复查的信' })
  const note = a('notes', { id: right, text: '可以复查的便签' })
  rejected(404, () => a('report', { kind: 'note', id: note.id }))
  rejected(404, () => b('report', { kind: 'room', id: 1 }))
  rejected(400, () => b('block', { kind: 'unknown', id: left }))
  rejected(400, () => b('report', { kind: 'room', id: left, reason: 'x'.repeat(81) }))
  b('report', { kind: 'room', id: left, reason: '请核对' })
  b('report', { kind: 'room', id: left, reason: '重复' })
  guest('report', { kind: 'room', id: left })
  b('report', { kind: 'note', id: note.id })
  const { reports } = review('list')
  assert.equal(reports.length, 3)
  assert.doesNotMatch(JSON.stringify(reports), /secret-/)
  const noteReport = String(reports.find((r) => r.kind === 'note').id)
  const [r1, r2] = reports.filter((r) => r.kind === 'room').map((r) => String(r.id))
  assert.equal(review('show', r1).currentContent.name, profile.name)
  assert.equal(b('state').rooms.length, 3)
  review('hide', noteReport)
  assert.equal(b('state').inbox, 0)
  assert.equal(b('notes?id=' + right).notes.length, 0)
  assert.equal(review('hide', r1).updated, 2)
  restart()
  assert.equal(a('state').restricted, true)
  assert.equal(b('state').rooms.length, 2)
  assert.equal(c('state').rooms.length, 2)
  assert.equal(b('bottles').received.length, 0)
  rejected(403, () => a('bottles', { text: 'blocked' }))
  rejected(403, () => a('knock', { id: right }))
  rejected(403, () => a('notes', { id: right, text: 'blocked' }))
  assert.throws(() => review('dismiss', r1))
  review('restore', r2)
  assert.equal(b('bottles').received[0].id, bottle.id)
  assert.equal(b('notes?id=' + right).notes.length, 0)
  review('restore', noteReport)
  assert.equal(b('state').inbox, note.id)
  assert.equal(review('list', 'restored').reports.length, 3)
})

test('bottle reports expose only the reported half to local review, and hiding suppresses both copies', (t) => {
  const { a, b, review } = setup(t)
  a('room', profile)
  b('room', profile)
  const { id } = a('bottles', { text: '原始信件' })
  b('bottles/reply', { id, text: '这是回复' })
  a('report', { kind: 'bottle', id })
  b('report', { kind: 'bottle', id })
  assert.deepEqual({ ...review('show', '1').currentContent }, { side: 'reply', text: '这是回复' })
  assert.deepEqual({ ...review('show', '2').currentContent }, { side: 'bottle', text: '原始信件' })
  review('dismiss', '1')
  assert.equal(a('bottles').sent.length, 1)
  review('hide', '2')
  assert.equal(a('bottles').sent.length, 0)
  assert.equal(a('state').bottles, 0)
  assert.equal(b('bottles').received.length, 0)
  rejected(404, () => b('bottles/star', { id }))
  assert.throws(() => review('hide', '1'))
  review('restore', '2')
  assert.equal(a('bottles').sent[0].id, id)
})
