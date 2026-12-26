import test from 'node:test'
import assert from 'node:assert/strict'
import { personality } from '../public/portrait.js'

const expectedId = 21
const day = 86400000
const instant = Date.parse('2026-12-12T01:59:59+08:00')
let generation = 0
const fresh = () => import('../scripts/solo-api.js?preview=' + ++generation)
async function preview(t, join = true) {
  t.mock.method(Date, 'now', () => instant)
  t.mock.method(globalThis, 'fetch', () => {
    throw new Error('单人版不得请求网络')
  })
  const adapter = await fresh()
  if (join) assert.deepEqual(await adapter.api('room', { name: '我的窗', expectedId: null }), { id: 21 })
  return adapter
}

test('single-tab preview has two labeled fictional neighbors, no remote service and no persistent session', async (t) => {
  const { api, dayOffset, advanceDay } = await preview(t, false)
  const { rooms, online, me } = await api('state')
  assert.deepEqual([rooms.length, rooms.filter((r) => r.demo).length, online, me], [20, 18, 2, null])
  assert.deepEqual(
    rooms.filter((r) => r.fictional).map((r) => r.id),
    [19, 20]
  )
  assert.ok(rooms.slice(-2).every((r) => r.name.includes('示例')))
  rooms[0].name = '被改写的名字'
  assert.notEqual((await api('state')).rooms[0].name, rooms[0].name)
  await assert.rejects(api('future'), /点亮/)
  await assert.rejects(api('bottles'), /点亮/)
  await api('room', { name: '星星', message: '只在这里', expectedId: null })
  await api('event', { event: 'share' })
  await api('presence', { online: false }, { keepalive: true })
  await api('room', { name: '新昵称', expectedId })
  let state = await api('state')
  assert.equal(state.me, expectedId)
  assert.equal(state.online, 2)
  assert.equal(state.rooms.at(-1).name, '新昵称')
  await api('presence', { online: true })
  assert.equal((await api('state')).online, 3)
  await assert.rejects(api('room', { name: '冒充', expectedId: 19 }))
  advanceDay()
  assert.equal(dayOffset(), 1)
  const reset = await fresh()
  state = await reset.api('state')
  assert.deepEqual([state.me, state.bottles, state.due, reset.dayOffset()], [null, 0, 0, 0])
  assert.equal((await api('state')).me, expectedId)
  assert.equal(fetch.mock.callCount(), 0)
})

test('virtual days deduplicate visits, rotate weather, unlock gifts and capture public rooms only', async (t) => {
  const { api, advanceDay } = await preview(t)
  const sky = new Set()
  await api('future', { expectedId, days: 7, text: '收好这封信' })
  for (let current = 1; current <= 7; current++) {
    const state = await api('state')
    assert.equal((await api('event', { event: 'visit' })).growth.days, current)
    assert.equal(state.growth.days, current)
    sky.add(state.weather)
    for (const [decor, n] of [
      [4, 2],
      [5, 3],
      [6, 7],
    ]) {
      const save = api('room', { expectedId, decor, name: '我的窗' })
      if (current < n) await assert.rejects(save, /解锁/)
      else assert.equal((await save).id, 21)
    }
    if (current < 7) advanceDay()
  }
  assert.equal(sky.size, 5)
  assert.equal((await api('state')).rooms.at(-1).decor, 6)
  const photo = await api('snapshot?date=2026-12-12')
  assert.equal(photo.capturedAt, instant + 1000)
  assert.equal(photo.rooms.at(-1).decor, 0)
  assert.ok(!JSON.stringify(photo).includes('收好这封信'))
  await assert.rejects(api('snapshot?date=1990-01-01'))
  assert.equal((await api('portrait?expectedId=21')).days, 7)
})

test('preview notes require a room and support paging, plain text, removal and knock counters', async (t) => {
  const { api } = await preview(t, false)
  await assert.rejects(api('knock', { id: 19 }), /请先点亮自己的房间/)
  await assert.rejects(api('notes', { id: 19, text: '晚安' }), /请先点亮自己的房间/)
  assert.ok((await api('notes?id=19')).notes.length)
  await api('room', { name: '七楼' })
  assert.equal((await api('knock', { id: 19 })).knocks, 1)
  const { id } = await api('notes', { id: 19, text: '<span>晚安</span>' })
  const list = await api('notes?id=19')
  assert.equal(list.notes[0].text, '<span>晚安</span>')
  assert.equal(list.notes[0].name, '七楼')
  assert.ok(list.notes[0].own)
  const older = await api('notes?id=19&before=' + id)
  assert.ok(!older.notes[0].own && !older.notes[0].canDelete)
  await assert.rejects(api('notes/' + older.notes[0].id, null, { method: 'DELETE' }))
  await api('notes/' + id, null, { method: 'DELETE' })
  assert.deepEqual(await api('notes?id=19'), older)
  const home = (await api('notes?id=21')).notes[0]
  assert.equal((await api('state')).inbox, home.id)
  assert.ok(home.canDelete)
  await api('notes/' + home.id, null, { method: 'DELETE' })
  assert.equal((await api('state')).inbox, 0)
})

test('mood map is voluntary, clears on day step, hides an unlit room and permits withdrawal', async (t) => {
  const { api, advanceDay } = await preview(t)
  const initial = await api('moods')
  assert.deepEqual(
    initial.groups.flatMap((g) => g.ids),
    [19, 20]
  )
  assert.equal(initial.mine, null)
  await api('moods', { expectedId, mood: 'miss' })
  assert.deepEqual((await api('moods')).groups[0].ids, [19, 21])
  await api('presence', { online: false })
  assert.deepEqual((await api('moods')).groups[0].ids, [19])
  await api('presence', { online: true })
  await api('moods', { expectedId, mood: null })
  assert.equal((await api('moods')).mine, null)
  await assert.rejects(api('moods', { expectedId, mood: 'fake' }))
  await api('moods', { expectedId, mood: 'hope' })
  advanceDay()
  assert.deepEqual(await api('moods'), initial)
})

test('example bottles, reply versions, read badge, stars and rolling seven-day portrait agree', async (t) => {
  const { api, advanceDay } = await preview(t)
  const box = await api('bottles?expectedId=21')
  const { id, text, version } = box.received[0]
  assert.equal((await api('state')).bottles, 1)
  assert.ok(text.includes('示例'))
  assert.equal('peer' in box.received[0], false)
  assert.equal((await api('bottles/read', { ids: [id], versions: { [id]: 0 } })).unread, 1)
  assert.equal((await api('bottles/read', { ids: [id], versions: { [id]: version } })).unread, 0)
  await api('bottles', { expectedId, text: '空中来信' })
  const sent = (await api('bottles')).sent[0]
  assert.ok(sent.delivered && sent.starred && sent.reply.includes('示例回信'))
  assert.equal(personality(await api('portrait')).title, '星光收藏家')
  await api('bottles/star', { expectedId, id })
  await api('bottles/reply', { expectedId, id, text: '晚安' })
  await assert.rejects(api('bottles/star', { id }))
  await assert.rejects(api('bottles/reply', { id, text: '重复' }))
  assert.ok((await api('bottles/pick', {})).id)
  assert.equal((await api('bottles/pick', {})).id, null)
  const active = await api('portrait?expectedId=21')
  assert.deepEqual(
    [active.sent, active.received, active.replies, active.answered, active.stars],
    [1, 2, 1, 1, 1]
  )
  assert.equal(personality(active).title, '晚安回信员')
  for (let i = 0; i < 7; i++) advanceDay()
  const later = await api('portrait')
  assert.deepEqual([later.days, later.sent, later.received, later.stars], [7, 0, 0, 0])
  assert.equal(personality(later).title, '月光收藏家')
})

test('blocks filter old snapshots, moods and letters and can be undone, reports only hide locally', async (t) => {
  const { api, advanceDay } = await preview(t)
  advanceDay()
  const id = (await api('bottles')).received[0].id
  await api('block', { kind: 'bottle', id })
  assert.equal((await api('state')).rooms.length, 20)
  assert.ok(!(await api('snapshot')).rooms.some((r) => r.id === 19))
  assert.deepEqual((await api('moods')).groups[0].ids, [])
  assert.equal((await api('bottles')).unread, 0)
  assert.equal((await api('portrait')).received, 0)
  await assert.rejects(api('notes?id=19'))
  await api('block', { kind: 'room', id: 20 })
  assert.equal((await api('bottles', { text: '漂流中' })).delivered, false)
  for (const block of (await api('blocks')).blocks) await api('unblock', { id: block.id })
  assert.equal((await api('state')).rooms.length, 21)
  assert.equal((await api('bottles')).unread, 1)
  const report = await api('report', { kind: 'bottle', id })
  assert.ok(report.local && report.message.includes('未提交'))
  assert.equal((await api('bottles')).received.length, 0)
  const note = (await api('notes?id=19')).notes[0]
  await api('report', { kind: 'note', id: note.id })
  assert.equal((await api('notes?id=19')).notes.length, 0)
  await api('report', { kind: 'room', id: 20 })
  assert.equal((await api('state')).rooms.length, 20)
  assert.deepEqual((await api('blocks')).blocks, [])
})

test('future mail stays in the tab, deduplicates and opens exactly on virtual day 7, 30 or 365', async (t) => {
  const { api, advanceDay } = await preview(t)
  const ids = new Map()
  for (const days of [7, 30, 365]) {
    const body = { expectedId, days, text: '第 ' + days + ' 天\n一切都好。', clientId: 'key-' + days }
    const letter = await api('future', body)
    assert.equal(letter.opensAt, instant + days * day)
    assert.deepEqual(await api('future', body), letter)
    await assert.rejects(api('future', { ...body, text: '冲突' }))
    ids.set(days, letter.id)
  }
  await assert.rejects(api('future', { expectedId, days: 30, text: '多寄一封' }))
  await assert.rejects(api('future?expectedId=19'))
  assert.ok(!JSON.stringify(await api('future?expectedId=21')).includes('一切都好'))
  for (let n = 1; n <= 365; n++) {
    const id = ids.get(n)
    if (id) await assert.rejects(api('future/open', { expectedId, id }), /还没到/)
    advanceDay()
    if (!id) continue
    assert.equal((await api('state')).due, 1)
    const opened = await api('future/open', { expectedId, id })
    assert.equal(opened.text, '第 ' + n + ' 天\n一切都好。')
    assert.deepEqual(await api('future/open', { expectedId, id }), opened)
    assert.equal((await api('state')).due, 0)
  }
  assert.equal(fetch.mock.callCount(), 0)
})

test('solo porch rotates at 06:00, only takes one labelled lamp, and never delivers to a live user', async (t) => {
  const { api, advanceDay } = await preview(t, false)
  const visitor = await api('porch')
  assert.equal(visitor.night, '2026-12-11')
  assert.equal(visitor.unread, 0)
  const options = { expectedId, night: visitor.night, kind: 'lamp' }
  await assert.rejects(api('porch/pick', options))
  await api('room', { name: '试住' })
  await assert.rejects(api('porch?expectedId=19'))
  const first = await api('porch/pick', options)
  assert.match(first.lamp.text, /示例留灯/)
  assert.equal(first.lamp.thanked, false)
  assert.equal('peer' in first.lamp, false)
  assert.deepEqual((await api('porch/pick', options)).lamp, first.lamp)
  const thanks = { ...options, id: first.lamp.id }
  await assert.rejects(api('porch/thank', { ...thanks, id: 9999 }))
  assert.equal((await api('porch/thank', thanks)).lamp.thanked, true)
  const post = { ...options, text: '仅此页说晚安' }
  const sent = await api('porch/post', post)
  assert.equal(sent.mine.lamp.text, post.text)
  assert.equal(sent.echoes[0].kind, 'lamp')
  assert.equal(sent.unread, first.unread + 1)
  assert.deepEqual(await api('porch/post', post), sent)
  await assert.rejects(api('porch/post', { ...post, text: '再留一盏' }))
  assert.equal((await api('state')).echoes, sent.unread)
  assert.equal((await api('porch')).mine.lamp, null)
  advanceDay()
  await assert.rejects(api('porch/post', post), /换夜/)
  const next = await api('porch?expectedId=21')
  assert.equal(next.night, '2026-12-12')
  assert.equal(next.mine.lamp, null)
  assert.equal(next.lamp, null)
  assert.notEqual(next.topic, visitor.topic)
  assert.equal(next.unread, sent.unread)
  assert.equal((await (await fresh()).api('state')).echoes, 0)
  assert.equal(fetch.mock.callCount(), 0)
})

test('fictional station rotates answers, respects local reports and blocks, marks just selected echoes', async (t) => {
  const { api } = await preview(t)
  const start = await api('porch?expectedId=21')
  const options = { expectedId, night: start.night, kind: 'radio' }
  const a = (await api('porch/pick', options)).radio
  const b = (await api('porch/pick', options)).radio
  assert.notEqual(a.id, b.id)
  assert.match(a.text + b.text, /示例投稿.*示例投稿/)
  assert.ok((await api('porch/thank', { ...options, id: b.id })).radio.thanked)
  const result = await api('report', { kind: 'radio', id: b.id, expectedId })
  assert.equal(result.local, true)
  assert.equal((await api('porch?expectedId=21')).radio, null)
  await assert.rejects(api('porch/thank', { ...options, id: b.id }))
  assert.deepEqual((await api('porch/pick', options)).radio, a)
  const post = await api('porch/post', { ...options, text: '<i>演示</i>' })
  assert.equal(post.mine.radio.text, '<i>演示</i>')
  const ids = start.echoes.map((e) => e.id)
  const state = await api('porch/read', { ...options, ids })
  assert.deepEqual(state.echoes.filter((e) => !e.read).map((e) => e.kind), ['radio'])
  assert.ok(state.echoes.every((e) => !('peer' in e || 'text' in e || 'target' in e)))
  assert.equal((await api('state')).bottles, 1)
  await api('block', { kind: 'radio', id: a.id, expectedId })
  assert.equal((await api('state')).echoes, 0)
  assert.equal((await api('porch/pick', options)).radio, null)
  await api('unblock', { id: (await api('blocks')).blocks[0].id })
  assert.equal((await api('state')).echoes, 1)
})

test('simulated observation fixture is flagged, date-bound, isolated from personal drafts and mutable views', async (t) => {
  const { api, advanceDay } = await preview(t)
  const initial = (await api('observation')).report
  assert.equal(initial.date, '2026-12-11')
  assert.equal(initial.demo, true)
  assert.ok(initial.counts.reduce((a, b) => a + b, 0) <= initial.online)
  initial.counts[0] = 500
  assert.notEqual((await api('observation')).report.counts[0], 500)
  await api('porch/post', { expectedId, night: '2026-12-11', kind: 'lamp', text: '只留在本页' })
  advanceDay()
  const next = (await api('observation')).report
  assert.equal(next.date, '2026-12-12')
  assert.equal(next.demo, true)
  assert.deepEqual(Object.keys(next).sort(), ['counts', 'date', 'demo', 'online'])
  assert.doesNotMatch(JSON.stringify(next), /只留在本页/)
  assert.equal((await api('observation?date=2099-01-01')).report, null)
  advanceDay()
  assert.deepEqual((await api('observation?date=2026-12-12')).report, next)
})
