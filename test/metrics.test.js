import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createHouseServer } from '../server.js'
import { seeds } from '../public/seeds.js'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { demoReport, openMetrics, report } from '../lib/metrics.js'
import { htmlReport, textReport } from '../scripts/metrics.js'

const midnight = Date.parse('2026-12-11T00:00:00+08:00')
const day = 86400000

async function serve(t, metricsEnabled = true) {
  const folder = mkdtempSync(join(tmpdir(), 'two-am-event-test-'))
  const database = join(folder, 'two-am.sqlite')
  let time = midnight
  const server = createHouseServer({ database, seeds, metricsEnabled, now: () => time })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const read = new DatabaseSync(database, { readOnly: true })
  t.after(async () => {
    read.close()
    await new Promise((done) => server.close(done))
  })
  function visitor(extras = {}) {
    let cookie = ''
    return async (path, body, status = 200) => {
      const r = await fetch(url + '/api/' + path, {
        method: body ? 'POST' : 'GET',
        headers: { Cookie: cookie, Origin: url, 'Content-Type': 'application/json', ...extras },
        body: body ? JSON.stringify(body) : undefined,
      })
      const next = r.headers.get('set-cookie')
      if (next) cookie = next.split(';')[0]
      const result = await r.json()
      assert.equal(r.status, status, JSON.stringify(result))
      return result
    }
  }
  return {
    visitor,
    stats: () => report(read, time),
    count: () => read.prepare('SELECT COUNT(*) AS n FROM metric_events').get().n,
    advance: () => {
      time += day
    },
  }
}

test('live HTTP measures foreground visits, never probes, demo knocks, self notes or fake joins', async (t) => {
  const { visitor, stats, count, advance } = await serve(t)
  const a = visitor(),
    b = visitor(),
    guest = visitor()
  await Promise.all([a('state'), b('state'), guest('state')])
  await a('event', { event: 'join' }, 400)
  assert.equal(count(), 0)
  for (const visit of [a, b, guest]) await visit('event', { event: 'visit' })
  const first = await a('room', seeds[0])
  const second = await b('room', seeds[1])
  await a('knock', { id: seeds[0].id })
  await a('notes', { id: first.id, text: '给自己的留言' })
  await guest('event', { event: 'share' })
  assert.equal(stats().interaction.n, 0)
  assert.equal(stats().share.n, 0)
  await a('knock', { id: second.id })
  await a('notes', { id: second.id, text: '给邻居的留言' })
  await b('event', { event: 'share' })
  advance()
  await a('presence', { tabId: 'foreground', online: true })
  await a('state')
  await b('event', { event: 'visit' })
  await b('event', { event: 'visit' })
  advance()
  const data = stats()
  assert.equal(data.conversion.d, 3)
  assert.equal(data.conversion.n, 2)
  assert.equal(data.d1.n, 1)
  assert.equal(data.d1.d, 2)
  assert.equal(data.interaction.n, 1)
  assert.equal(data.share.n, 1)
})

test('DNT, GPC and disabled metrics suppress all five event types while rooms stay functional', async (t) => {
  for (const enabled of [true, false]) {
    const { visitor, count, advance } = await serve(t, enabled)
    const a = visitor(enabled ? { DNT: '1' } : {})
    const b = visitor(enabled ? { 'Sec-GPC': '1' } : {})
    await a('event', { event: 'visit' })
    await a('room', seeds[0])
    const second = await b('room', seeds[1])
    await a('knock', { id: second.id })
    await b('event', { event: 'share' })
    advance()
    await b('event', { event: 'visit' })
    assert.equal((await a('state')).rooms.length, seeds.length + 2)
    assert.equal(count(), 0)
  }
})

function fixture(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const { record } = openMetrics(db)
  return { record, db }
}

test('metrics store only a separate pseudonym, event and day; visits are deduplicated in Beijing time', (t) => {
  const { db, record } = fixture(t)
  const identity = 'a'.repeat(64)
  assert.equal(record(identity, 'visit', midnight - 1000), true)
  assert.equal(record(identity, 'visit', midnight - 1), false)
  assert.equal(record(identity, 'visit', midnight), true)
  assert.equal(record(identity, 'arbitrary text', midnight), false)
  assert.equal(record('', 'join', midnight), false)
  assert.throws(() => record(identity, 'join', NaN))
  const rows = db.prepare('SELECT * FROM metric_events ORDER BY day').all()
  assert.equal(rows.length, 2)
  assert.notEqual(rows[0].actor, identity)
  assert.deepEqual(Object.keys(rows[0]), ['actor', 'event', 'day'])
  assert.equal(rows[0].day + 1, rows[1].day)
  const data = report(db, midnight)
  assert.equal(data.conversion.d, 1)
  assert.equal(data.conversion.percent, 0)
  for (const output of [JSON.stringify(data), htmlReport(data), textReport(data)]) {
    assert.ok(!output.includes(rows[0].actor))
    assert.ok(!output.includes(identity))
  }
})

test('D1 and D7 include only completed calendar dates and exact-day returns', (t) => {
  const { db, record } = fixture(t)
  for (const user of ['visitor', 'regular', 'week-only', 'missing'])
    record(user, 'visit', midnight - 60_000)
  for (const user of ['regular', 'week-only', 'missing']) record(user, 'join', midnight - 1)
  assert.equal(record('regular', 'join', midnight + day), false)
  record('regular', 'active', midnight)
  record('week-only', 'active', midnight + 6 * day)
  record('missing', 'active', midnight + day)
  record('late', 'join', midnight + 6 * day)
  const partial = report(db, midnight + day - 1)
  assert.equal(partial.conversion.percent, 75)
  assert.equal(partial.d1.status, 'waiting')
  assert.equal(partial.d1.percent, null)
  assert.equal(partial.d1.pending, 3)
  assert.equal(partial.cohorts[0].d1, null)
  const mature = report(db, midnight + day)
  assert.equal(mature.d1.n, 1)
  assert.equal(mature.d1.d, 3)
  assert.equal(mature.d1.status, 'small')
  assert.equal(mature.d7.d, 0)
  assert.equal(report(db, midnight + 7 * day - 1).d7.d, 0)
  const after = report(db, midnight + 7 * day)
  assert.equal(after.d7.n, 1)
  assert.equal(after.d7.d, 3)
  assert.equal(after.d7.pending, 1)
  assert.equal(after.d1.pending, 1)
  assert.equal(after.residents.n, 4)
  assert.equal(after.cohorts[1].d7, 1)
})

test('legacy identities and guest actions do not inflate v2 conversion or sharing', (t) => {
  const { db, record } = fixture(t)
  record('legacy', 'active', midnight)
  record('legacy', 'visit', midnight)
  record('guest', 'visit', midnight)
  record('first', 'share', midnight)
  record('first', 'interact', midnight)
  record('first', 'join', midnight)
  record('second', 'join', midnight)
  for (const user of ['guest', 'legacy', 'second'])
    for (const event of ['share', 'interact']) {
      record(user, event, midnight)
      record(user, event, midnight + day)
    }
  const result = report(db, midnight + day)
  assert.equal(result.conversion.n, 2)
  assert.equal(result.conversion.d, 3)
  assert.equal(result.share.n, 1)
  assert.equal(result.share.d, 2)
  assert.equal(result.interaction.percent, 50)
  assert.equal(result.interaction.status, 'small')
})

test('small cohorts never imply success, and rates compare unrounded counts to target', (t) => {
  const { db, record } = fixture(t)
  const empty = report(db, midnight)
  assert.equal(empty.conversion.percent, null)
  assert.equal(empty.d1.status, 'small')
  assert.ok(htmlReport(empty).includes('尚无新入住'))
  for (let i = 0; i < 100; i++) {
    record('user-' + i, 'join', midnight)
    if (i < 25) record('user-' + i, 'active', midnight + day)
    if (i < 9) record('user-' + i, 'active', midnight + 7 * day)
    if (i < 30) record('user-' + i, 'interact', midnight)
    if (i < 10) record('user-' + i, 'share', midnight)
  }
  const data = report(db, midnight + 8 * day)
  assert.equal(data.residents.status, 'met')
  assert.equal(data.d1.status, 'met')
  assert.equal(data.d7.status, 'below')
  assert.equal(data.interaction.status, 'met')
  assert.equal(data.share.status, 'met')
})

test('the labeled synthetic report is reproducible and never opens a live database', (t) => {
  const data = demoReport()
  assert.deepEqual(data, demoReport())
  assert.equal(data.source, 'synthetic')
  assert.equal(data.residents.n, 140)
  assert.equal(data.d1.n, 32)
  assert.equal(data.d1.d, 120)
  assert.equal(data.d7.d, 100)
  assert.equal(data.d7.n, 9)
  assert.equal(data.share.n, 13)
  assert.equal(data.interaction.n, 51)
  const folder = mkdtempSync(join(tmpdir(), 'two-am-insights-'))
  const file = join(folder, 'report.html')
  const dbpath = join(folder, 'two-am.sqlite')
  const cli = (...args) =>
    execFileSync(process.execPath, [join(import.meta.dirname, '../scripts/metrics.js'), ...args], {
      env: { ...process.env, DATA_DIR: folder },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  cli('--demo', '--html', file)
  assert.equal(existsSync(dbpath), false)
  assert.match(readFileSync(file, 'utf8'), /合成演示/)
  const db = new DatabaseSync(dbpath)
  t.after(() => db.close())
  openMetrics(db).record('only', 'join', Date.UTC(2000, 0, 1))
  assert.equal(JSON.parse(cli('--json')).residents.n, 1)
  assert.throws(() => cli('--html', file))
  assert.equal(readFileSync(file, 'utf8'), htmlReport(data))
})
