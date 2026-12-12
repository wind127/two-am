import { createHmac } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const FAST = 30_000
const MIN_SAMPLE = 100
const events = new Set(['visit', 'join', 'active', 'interact', 'response', 'share'])

function night(time) {
  if (!Number.isSafeInteger(time) || Math.abs(time) > 8e15) throw new RangeError('时间无效')
  // Beijing 06:00 starts a new night. 00:00–05:59 belongs to the previous one.
  return Math.floor((time + 2 * HOUR) / DAY)
}

// A single row per browser. Only the time-to-join metric needs exact times.
// Flags cannot leak later activity into an earlier report: they are only set
// inside their respective windows and only counted once those windows end.
export function openNightMetrics(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS night_metric_key (
      id INTEGER PRIMARY KEY CHECK(id=1), secret BLOB NOT NULL
    ) STRICT;
    INSERT OR IGNORE INTO night_metric_key VALUES(1,randomblob(32));
    CREATE TABLE IF NOT EXISTS night_metrics (
      actor BLOB PRIMARY KEY, firstAt INTEGER, joinedAt INTEGER, start INTEGER,
      source TEXT CHECK(source IN ('room','report')),
      interaction INTEGER NOT NULL DEFAULT 0, response INTEGER NOT NULL DEFAULT 0,
      share INTEGER NOT NULL DEFAULT 0, n1 INTEGER NOT NULL DEFAULT 0, n7 INTEGER NOT NULL DEFAULT 0
    ) STRICT, WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS night_metrics_join ON night_metrics(joinedAt) WHERE joinedAt IS NOT NULL;
  `)
  const { secret } = db.prepare('SELECT secret FROM night_metric_key WHERE id=1').get()
  const visit = db.prepare(
    'INSERT OR IGNORE INTO night_metrics(actor,firstAt,source) VALUES (?,?,?)'
  )
  // If a visit request was lost or delayed, never manufacture a zero duration.
  // A later tagged room link cannot change a previous, untagged first visit.
  const join = db.prepare(`
    INSERT INTO night_metrics(actor,joinedAt,start,source) VALUES (?,?,?,?)
    ON CONFLICT(actor) DO UPDATE SET joinedAt=excluded.joinedAt,start=excluded.start
      WHERE joinedAt IS NULL AND firstAt<=excluded.joinedAt
  `)
  const active = db.prepare(`
    UPDATE night_metrics SET n1=MAX(n1,start+1=$night), n7=MAX(n7,start+7=$night)
    WHERE actor=$actor AND (($night=start+1 AND n1=0) OR ($night=start+7 AND n7=0))
  `)
  const marks = new Map()
  for (const [event, field] of [['interact', 'interaction'], ['response', 'response'], ['share', 'share']]) {
    marks.set(event, db.prepare(`
      UPDATE night_metrics SET ${field}=1
      WHERE actor=? AND joinedAt<=? AND joinedAt>? AND ${field}=0
    `))
  }
  function record(user, event, time, source) {
    if (typeof user !== 'string' || !user || !events.has(event)) return false
    const start = night(time)
    const actor = createHmac('sha256', secret).update('two-am/night/v4/').update(user).digest()
    const tag = source === 'room' || source === 'report' ? source : null
    if (event === 'visit') return visit.run(actor, time, tag).changes === 1
    if (event === 'join') return join.run(actor, time, start, tag).changes === 1
    if (event === 'active') return active.run({ actor, night: start }).changes === 1
    return marks.get(event).run(actor, time, time - DAY).changes === 1
  }
  return { record }
}

function status(d, pending, met) {
  if (!d && pending) return 'waiting'
  if (d < MIN_SAMPLE) return 'small'
  return met ? 'met' : 'below'
}

function rate(n, d, target, pending = 0) {
  return {
    n, d, target, pending,
    percent: d ? Number((100 * n / d).toFixed(2)) : null,
    status: status(d, pending, 100 * n >= d * target),
  }
}

function latency(samples, unknown, pending) {
  samples.sort((a, b) => a - b)
  const d = samples.length
  const p50Ms = d ? (samples[(d - 1) >> 1] + samples[d >> 1]) / 2 : null
  return {
    n: samples.filter((t) => t <= FAST).length, d, unknown, pending, targetMs: FAST,
    p50Ms, p90Ms: d ? samples[Math.ceil(.9 * d) - 1] : null,
    status: status(d, pending, p50Ms <= FAST),
  }
}

export function summarizeNight(db, now = Date.now()) {
  const today = night(now)
  let residents = 0, full = 0, interactions = 0, responses = 0, shares = 0
  let room = 0, report = 0, unknown = 0, pending = 0
  let n1 = 0, n7 = 0, eligible1 = 0, eligible7 = 0
  const samples = []
  const groups = new Map()
  // Only read the new table. Never infer missing joins from rooms or old logs.
  const available = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='night_metrics'").get()
  const rows = available ? db.prepare(`
    SELECT firstAt, joinedAt, start, source, interaction, response, share, n1, n7
    FROM night_metrics WHERE joinedAt<=?
  `).iterate(now) : []
  for (const r of rows) {
    residents++
    if (r.source === 'room') room++
    if (r.source === 'report') report++
    if (r.firstAt === null || r.firstAt > r.joinedAt) unknown++
    else if (now - r.firstAt < FAST) pending++
    else samples.push(r.joinedAt - r.firstAt)

    const next = today > r.start + 1
    const week = today > r.start + 7
    if (!groups.has(r.start)) groups.set(r.start, {
      night: new Date(r.start * DAY).toISOString().slice(0, 10),
      size: 0, full: 0, response: 0, n1: next ? 0 : null, n7: week ? 0 : null,
    })
    const group = groups.get(r.start)
    group.size++
    if (now - r.joinedAt >= DAY) {
      full++
      group.full++
      interactions += r.interaction
      responses += r.response
      group.response += r.response
      shares += r.share
    }
    if (next) {
      eligible1++
      n1 += r.n1
      group.n1 += r.n1
    }
    if (week) {
      eligible7++
      n7 += r.n7
      group.n7 += r.n7
    }
  }
  return {
    source: 'local',
    available: !!available,
    asOfBeijing: new Date(now + 8 * HOUR).toISOString().slice(0, 19).replace('T', ' '),
    pilotSize: MIN_SAMPLE,
    residents,
    admission: latency(samples, unknown, pending),
    interaction: rate(interactions, full, 40, residents - full),
    response: rate(responses, full, 50, residents - full),
    n1: rate(n1, eligible1, 25, residents - eligible1),
    n7: rate(n7, eligible7, 10, residents - eligible7),
    referral: { ...rate(room + report, residents, 10), room, report },
    shareIntents24h: shares,
    cohorts: Array.from(groups.values()).sort((a, b) => b.night.localeCompare(a.night)),
  }
}

// Demonstrations never open a file or take a database argument.
export function demoNight({ pilot = false } = {}) {
  const db = new DatabaseSync(':memory:')
  const now = Date.parse('2026-12-12T10:00:00+08:00')
  try {
    const { record } = openNightMetrics(db)
    // age, size, interactions, responses, next-night, seventh-night, room and report referrals
    const groups = pilot
      ? [[10, 100, 40, 50, 25, 10, 6, 4]]
      : [
          [14, 60, 25, 24, 14, 7, 2, 3],
          [10, 40, 20, 20, 12, 2, 3, 2],
          [3, 20, 11, 11, 7, 0, 1, 1],
          [1, 10, 6, 5, 0, 0, 1, 0],
          [0, 10, 8, 8, 0, 0, 0, 0],
        ]
    for (const [days, count, actions, echoes, next, week, room, report] of groups) {
      for (let i = 0; i < count; i++) {
        const user = 'demo-' + days + '-' + i
        const time = now - days * DAY - 60_000
        const seconds = pilot ? 30 : 14 + i
        if (pilot || i || days !== 0) {
          record(user, 'visit', time - seconds * 1000, i < room ? 'room' : i < room + report ? 'report' : null)
        }
        record(user, 'join', time)
        if (i < actions) record(user, 'interact', time + 5000)
        if (i < echoes) record(user, 'response', time + 10_000)
        if (i < 3) record(user, 'share', time + 15_000)
        if (i < next) record(user, 'active', time + DAY)
        if (i < week) record(user, 'active', time + 7 * DAY)
      }
    }
    return { ...summarizeNight(db, now), source: 'synthetic' }
  } finally {
    db.close()
  }
}
