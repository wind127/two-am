import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { openMetrics, report } from '../lib/metrics.js'
import { demoNight, openNightMetrics, summarizeNight } from '../lib/night-metrics.js'
import { htmlNight, textNight } from '../scripts/night-metrics.js'
import { createHouseServer } from '../server.js'
import { seeds } from '../scripts/seeds.js'

const hour = 3_600_000
const day = 24 * hour
const midnight = Date.parse('2026-12-12T00:00:00+08:00')
const six = midnight + 6 * hour

function fixture(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  return { db, ...openNightMetrics(db), read: (time) => summarizeNight(db, time) }
}

test('natural-day and night clocks coexist, including 23:59–00:01 and exact 06:00 boundaries', (t) => {
  const { db, record, read } = fixture(t)
  const old = openMetrics(db)
  for (const write of [old.record, record]) {
    write('same', 'join', midnight - 60_000)
    write('same', 'active', midnight + 60_000)
    write('same', 'active', six - 1)
  }
  assert.equal(report(db, midnight + day).d1.n, 1)
  assert.equal(read(six + day - 1).n1.status, 'waiting')
  assert.equal(read(six + day).n1.d, 1)
  assert.equal(read(six + day).n1.n, 0)
  record('new', 'join', six - 1)
  assert.equal(record('new', 'active', six), true)
  assert.equal(record('new', 'active', six + 1), false)
  assert.equal(record('new', 'active', six + 6 * day), true)
  assert.equal(record('same', 'active', six + 7 * day), false)
  const pending = read(six + 7 * day - 1)
  assert.equal(pending.n7.pending, 2)
  assert.equal(pending.n7.n, 0)
  assert.equal(pending.cohorts[0].n7, null)
  record('later', 'join', six)
  const d = read(six + 7 * day)
  assert.deepEqual(d.cohorts.map((g) => [g.night, g.n1, g.n7]), [
    ['2026-12-12', 0, null], ['2026-12-11', 1, 1],
  ])
  assert.equal(d.n7.n, 1)
  assert.equal(d.n7.d, 2)
  assert.equal(d.n7.pending, 1)
  assert.equal(d.n7.status, 'small')
})

test('only a completed 24-hour interval can add an interaction, response or share intent', (t) => {
  const { record, read } = fixture(t)
  for (const event of ['interact', 'response', 'share', 'active']) {
    assert.equal(record('first', event, six), false)
    record('guest', 'visit', six)
    assert.equal(record('guest', event, six), false)
  }
  record('first', 'join', six)
  record('late', 'join', six)
  for (const event of ['interact', 'response', 'share']) {
    assert.equal(record('first', event, six - 1), false)
    assert.equal(record('first', event, six + day - 1), true)
    assert.equal(record('first', event, six + day - 1), false)
    assert.equal(record('late', event, six + day), false)
  }
  record('ongoing', 'join', six + 1)
  record('ongoing', 'response', six + 2)
  for (const name of ['interaction', 'response']) {
    const before = read(six + day - 1)[name]
    assert.equal(before.status, 'waiting')
    assert.equal(before.percent, null)
    assert.equal(before.n, 0)
    const mature = read(six + day)[name]
    assert.equal(mature.n, 1)
    assert.equal(mature.d, 2)
    assert.equal(mature.pending, 1)
    assert.equal(mature.percent, 50)
    assert.equal(mature.status, 'small')
  }
  assert.equal(read(six + day).shareIntents24h, 1)
  assert.equal(read(six + day + 1).response.n, 2)
})

test('admission includes multi-day lags and excludes absent, late and still-open first visits', (t) => {
  const { record, read } = fixture(t)
  record('slow', 'visit', six)
  record('slow', 'visit', six + 5 * day)
  record('slow', 'join', six + 5 * day + 10_000)
  record('missed', 'join', six)
  assert.equal(record('missed', 'visit', six + 1), false)
  record('quick', 'visit', six)
  record('quick', 'join', six + 30_000)
  record('instant', 'visit', six)
  record('instant', 'join', six + 1)
  assert.equal(read(six + 29_999).admission.status, 'waiting')
  const a = read(six + 30_000).admission
  assert.equal(a.n, 2)
  assert.equal(a.unknown, 1)
  assert.equal(a.p50Ms, 15_000.5)
  const b = read(six + 6 * day).admission
  assert.equal(b.p50Ms, 30_000)
  assert.equal(b.p90Ms, 5 * day + 10_000)
  assert.equal(b.d, 3)
  assert.equal(b.unknown, 1)
  assert.equal(b.n, 2)
})

test('first source wins, untagged stays untagged and share clicks never create referrals', (t) => {
  const { record, db, read } = fixture(t)
  const secret = 'private-identity-123'
  record(secret, 'visit', six, 'room')
  record(secret, 'visit', six + 30, 'report')
  record(secret, 'join', six + 100, 'report')
  assert.equal(record(secret, 'join', six + 101, 'report'), false)
  record('untagged', 'visit', six)
  record('untagged', 'visit', six + 50, 'room')
  record('untagged', 'join', six + 100, 'room')
  record('direct', 'join', six, 'report')
  record('bad', 'visit', six, '<script>private-source</script>')
  record('bad', 'join', six)
  record('bad', 'share', six)
  record('left', 'visit', six, 'room')
  assert.equal(record('', 'visit', six), false)
  assert.equal(record('bad', 'first', six), false)
  assert.throws(() => record('bad', 'share', NaN), RangeError)
  const d = read(six + day)
  assert.equal(d.residents, 4)
  assert.equal(d.referral.room, 1)
  assert.equal(d.referral.report, 1)
  assert.equal(d.referral.n, 2)
  assert.equal(d.referral.d, 4)
  assert.equal(d.shareIntents24h, 1)
  const rows = db.prepare('SELECT * FROM night_metrics').all()
  assert.equal(rows.length, 5)
  assert.ok(rows.every((r) => r.actor.byteLength === 32))
  assert.doesNotMatch(JSON.stringify(rows) + JSON.stringify(d) + htmlNight(d), /private-identity|private-source/)
  assert.doesNotMatch(JSON.stringify(d), /actor|firstAt|joinedAt/)
})

test('small samples, exact thresholds and values just below thresholds use unrounded data', (t) => {
  const { record, read } = fixture(t)
  for (let i = 0; i < 101; i++) {
    const id = 'trial' + i
    record(id, 'visit', six, i < 10 ? 'room' : undefined)
    record(id, 'join', six + (i < 50 ? 30_000 : 30_001))
    if (i < 50) record(id, 'response', six + hour)
    if (i === 98) assert.equal(read(six + day * 2).response.status, 'small')
    if (i === 99) {
      const d = read(six + day * 2)
      assert.equal(d.response.status, 'met')
      assert.equal(d.referral.status, 'met')
      assert.equal(d.admission.p50Ms, 30_000.5)
      assert.equal(d.admission.status, 'below')
    }
  }
  const d = read(six + day * 2)
  assert.equal(d.response.status, 'below')
  assert.equal(d.referral.status, 'below')
  const pilot = demoNight({ pilot: true })
  for (const key of ['admission', 'n1', 'n7', 'interaction', 'response', 'referral']) {
    assert.equal(pilot[key].status, 'met')
    assert.equal(pilot[key].d, 100)
  }
})

test('old or query-only databases never need writes, and a reopened service keeps night identities', (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  openMetrics(db).record('old', 'join', six)
  db.exec('PRAGMA query_only=ON')
  const old = summarizeNight(db, six)
  assert.equal(old.available, false)
  assert.equal(old.residents, 0)
  assert.match(textNight(old), /尚无夜间统计表/)
  db.exec('PRAGMA query_only=OFF')
  openNightMetrics(db).record('new', 'join', six)
  openNightMetrics(db).record('new', 'active', six + day)
  db.exec('PRAGMA query_only=ON')
  const d = summarizeNight(db, six + 2 * day)
  assert.equal(d.n1.n, 1)
  assert.equal(d.n1.d, 1)
  assert.equal(d.residents, 1)
})

test('demo CLI always uses synthetic data, exports offline HTML outside public and cannot overwrite', () => {
  const dir = mkdtempSync(join(tmpdir(), 'night-metrics-cli-'))
  const opts = { env: { ...process.env, DATA_DIR: dir }, encoding: 'utf8', stdio: 'pipe' }
  const script = 'scripts/night-metrics.js'
  const out = join(dir, 'demo.html')
  const args = [script, '--demo', '--html', out]
  const d = demoNight()
  assert.equal(d.source, 'synthetic')
  assert.equal(d.response.n, 60)
  assert.equal(d.response.d, 130)
  assert.equal(d.n7.pending, 40)
  assert.deepEqual(JSON.parse(execFileSync(process.execPath, [script, '--demo', '--json'], opts)), d)
  execFileSync(process.execPath, args, opts)
  const html = readFileSync(out, 'utf8')
  assert.equal(html, htmlNight(d))
  assert.match(html, /合成演示 · 虚构样本/)
  assert.doesNotMatch(html, /<script|<iframe|https?:\/\//i)
  assert.equal(spawnSync(process.execPath, args, opts).status, 1)
  assert.equal(spawnSync(process.execPath, [script, '--demo', '--html', 'public/'], opts).status, 1)
  assert.match(spawnSync(process.execPath, [script, '--demo', '--html', 'public/bad.html'], opts).stderr, /public/)
  assert.equal(existsSync(join(dir, 'two-am.sqlite')), false)
})

async function setup(t, metricsEnabled = true) {
  const database = join(mkdtempSync(join(tmpdir(), 'night-http-')), 'two-am.sqlite')
  let time = midnight
  const server = createHouseServer({ database, seeds, metricsEnabled, now: () => time })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  const db = new DatabaseSync(database, { readOnly: true })
  t.after(async () => {
    db.close()
    await new Promise((finish) => server.close(finish))
  })
  function guest(extra = {}) {
    let cookie = ''
    return async (path, body, status = 200) => {
      const res = await fetch(origin + '/api/' + path, {
        method: body ? 'POST' : 'GET',
        headers: { origin, 'Content-Type': 'application/json', cookie, ...extra },
        body: body ? JSON.stringify(body) : undefined,
      })
      cookie = res.headers.get('set-cookie')?.split(';')[0] || cookie
      const result = await res.json()
      assert.equal(res.status, status, JSON.stringify(result))
      return result
    }
  }
  return {
    guest, advance: (ms) => { time += ms },
    read: () => summarizeNight(db, time),
    rows: () => db.prepare('SELECT COUNT(*) n FROM night_metrics').get().n,
  }
}

test('live HTTP suppresses disabled telemetry, DNT, GPC, own posts, demo actions and forged responses', async (t) => {
  for (const enabled of [true, false]) {
    const { guest, advance, rows, read } = await setup(t, enabled)
    const a = guest(enabled ? { DNT: '1' } : {})
    const b = guest(enabled ? { 'Sec-GPC': '1' } : {})
    await a('event', { event: 'visit', source: 'room' })
    const { id } = await a('room', seeds[0])
    await b('room', seeds[1])
    await b('notes', { id, text: '不统计' })
    assert.equal(rows(), 0)
    const c = guest()
    const own = await c('room', seeds[2])
    await c('event', { event: 'response' }, 400)
    await c('notes', { id: own.id, text: '给自己' })
    await c('knock', { id: seeds[0].id })
    await a('notes', { id: own.id, text: '退出统计' })
    const visitor = guest()
    await visitor('notes', { id: own.id, text: '游客留言' }, 403)
    await visitor('knock', { id: own.id }, 403)
    advance(day)
    assert.equal(read().interaction.n, 0)
    assert.equal(read().response.n, 0)
    assert.equal(rows(), enabled ? 1 : 0)
  }
})

test('real foreground HTTP visits, real room links and note replies use the first server timestamp', async (t) => {
  const { guest, advance, read } = await setup(t)
  const a = guest(), b = guest()
  await a('event', { event: 'visit', source: 'report' })
  advance(20_000)
  const { id } = await a('room', { ...seeds[0], source: 'room' })
  await b('room', { ...seeds[1], source: 'room' })
  await b('notes', { id, text: '早安' })
  advance(day)
  await a('event', { event: 'visit' })
  advance(day)
  const d = read()
  assert.equal(d.n1.n, 1)
  assert.equal(d.response.n, 1)
  assert.equal(d.interaction.n, 1)
  assert.equal(d.admission.p50Ms, 20_000)
  assert.equal(d.admission.unknown, 1)
  assert.equal(d.referral.room, 1)
  assert.equal(d.referral.report, 1)
})

test('each successful star, bottle reply or porch thank can count as a response, not just delivery', async (t) => {
  for (const action of ['star', 'reply', 'lamp', 'radio']) {
    const { guest, advance, read } = await setup(t)
    const a = guest(), b = guest()
    const sender = await a('room', seeds[0])
    const reader = await b('room', seeds[1])
    if (action === 'star' || action === 'reply') {
      const bottle = await a('bottles', { text: '晚安' })
      assert.ok(bottle.delivered)
      await b('bottles/' + action, { id: bottle.id, text: '早安' })
    } else {
      const base = { night: '2026-12-11', kind: action }
      await a('porch/post', { ...base, expectedId: sender.id, text: '留一盏灯' })
      const picked = await b('porch/pick', { ...base, expectedId: reader.id })
      const thank = { ...base, expectedId: reader.id, id: picked[action].id }
      await b('porch/thank', thank)
      await b('porch/thank', thank)
    }
    advance(day)
    assert.equal(read().response.n, 1)
    assert.equal(read().response.d, 2)
  }
})
