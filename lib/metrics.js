import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

const dayMs = 86400000
const events = new Set(['visit', 'join', 'active', 'interact', 'share'])
const pilotSize = 100
const date = (day) => new Date(day * dayMs).toISOString().slice(0, 10)

function localDay(time) {
  if (!Number.isSafeInteger(time) || Math.abs(time) > 8e15) throw new RangeError('时间无效')
  return Math.floor((time + 8 * 3600000) / dayMs)
}

// Only one bit of evidence per identity, event and local day. The separate
// namespace keeps raw cookie digests out of this table and all reports.
export function openMetrics(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS metric_events (
      actor TEXT NOT NULL, event TEXT NOT NULL, day INTEGER NOT NULL,
      PRIMARY KEY(actor, event, day),
      CHECK(event IN ('visit','join','active','interact','share'))
    ) STRICT, WITHOUT ROWID;
    CREATE UNIQUE INDEX IF NOT EXISTS metric_first_join ON metric_events(actor) WHERE event='join';
  `)
  const write = db.prepare(
    'INSERT INTO metric_events(actor,event,day) VALUES (?,?,?) ON CONFLICT DO NOTHING'
  )
  const joined = db.prepare("SELECT 1 FROM metric_events WHERE actor=? AND event='join' AND day<=?")
  function record(user, event, time) {
    if (!events.has(event) || typeof user !== 'string' || !user) return false
    const actor = createHash('sha256').update('two-am/metrics/v2/').update(user).digest('hex')
    const day = localDay(time)
    // A visitor can interact with demo windows or export pictures before joining.
    // Such actions cannot qualify this identity later, even on the same day.
    if ((event === 'interact' || event === 'share') && !joined.get(actor, day)) return false
    return write.run(actor, event, day).changes > 0
  }
  return { record }
}

function rate(n, d, target, pending = 0) {
  const status =
    !d && pending ? 'waiting' : d < pilotSize ? 'small' : n * 100 >= d * target ? 'met' : 'below'
  return { n, d, target, pending, percent: d ? Number(((100 * n) / d).toFixed(2)) : null, status }
}

// Query and aggregate in a single SQLite snapshot. Never return per-actor rows.
// Days still in progress are excluded from the D1/D7 denominators.
export function report(db, time = Date.now()) {
  const today = localDay(time)
  const rows = db
    .prepare(
      `
    WITH people AS (
      SELECT actor,
        MIN(day) FILTER(WHERE event='join') AS start,
        MAX(event='active') AS active, MAX(event='visit') AS visited,
        MAX(event='interact') AS interacted, MAX(event='share') AS shared
      FROM metric_events WHERE day<=? GROUP BY actor
    )
    SELECT start, COUNT(*) AS total, SUM(interacted) AS interactions, SUM(shared) AS shares,
      SUM(EXISTS(SELECT 1 FROM metric_events AS m
        WHERE m.actor=p.actor AND m.event='active' AND m.day=p.start+1)) AS nextDay,
      SUM(EXISTS(SELECT 1 FROM metric_events AS m
        WHERE m.actor=p.actor AND m.event='active' AND m.day=p.start+7)) AS week
    FROM people AS p
    WHERE start IS NOT NULL OR (visited=1 AND active=0)
    GROUP BY start ORDER BY start DESC
  `
    )
    .all(today)

  let visitors = 0,
    residents = 0,
    interactions = 0,
    shares = 0
  let nextDay = 0,
    week = 0,
    eligible1 = 0,
    eligible7 = 0
  const cohorts = []
  for (const row of rows) {
    visitors += row.total
    if (row.start === null) continue
    const mature1 = row.start + 1 < today
    const mature7 = row.start + 7 < today
    if (mature1) {
      nextDay += row.nextDay
      eligible1 += row.total
    }
    if (mature7) {
      week += row.week
      eligible7 += row.total
    }
    residents += row.total
    interactions += row.interactions
    shares += row.shares
    cohorts.push({
      day: date(row.start),
      size: row.total,
      d1: mature1 ? row.nextDay : null,
      d7: mature7 ? row.week : null,
      interactions: row.interactions,
      shares: row.shares,
    })
  }
  return {
    source: 'local',
    asOf: date(today),
    pilotSize,
    residents: { n: residents, target: pilotSize, status: residents < pilotSize ? 'small' : 'met' },
    conversion: rate(residents, visitors, 30),
    d1: rate(nextDay, eligible1, 25, residents - eligible1),
    d7: rate(week, eligible7, 10, residents - eligible7),
    interaction: rate(interactions, residents, 30),
    share: rate(shares, residents, 10),
    cohorts,
  }
}

// The demonstration owns a separate in-memory connection. There is no path
// parameter and it cannot seed the live service. Numbers are designed fixtures.
export function demoReport() {
  const db = new DatabaseSync(':memory:')
  const time = Date.parse('2026-12-12T12:00:00+08:00')
  try {
    const { record } = openMetrics(db)
    // Days ago, admissions, D1 returns, D7 returns, interactions, share intents.
    const groups = [
      [16, 35, 10, 5, 12, 5],
      [12, 30, 8, 1, 11, 5],
      [8, 35, 10, 3, 9, 1],
      [3, 20, 4, 0, 11, 1],
      [1, 10, 3, 0, 4, 1],
      [0, 10, 0, 0, 4, 0],
    ]
    for (const [ago, count, d1, d7, interactions, shares] of groups) {
      const start = time - ago * dayMs
      for (let i = 0; i < 70; i++) {
        const user = 'fixture-' + ago + '-' + i
        record(user, 'visit', start)
        if (i >= count) continue
        record(user, 'join', start)
        if (i < d1) record(user, 'active', start + dayMs)
        if (i < d7) record(user, 'active', start + 7 * dayMs)
        if (i < interactions) record(user, 'interact', start)
        if (i < shares) record(user, 'share', start)
      }
    }
    return { ...report(db, time), source: 'synthetic' }
  } finally {
    db.close()
  }
}
