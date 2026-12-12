import { createHash, createHmac } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

const dayMs = 86400000
const events = new Set(['visit', 'join', 'active', 'interact', 'share'])
const pilotSize = 100
const responseWindow = 7 * dayMs
const date = (day) => new Date(day * dayMs).toISOString().slice(0, 10)

function validateTime(time) {
  if (!Number.isSafeInteger(time) || Math.abs(time) > 8e15) throw new RangeError('时间无效')
}
function localDay(time) {
  validateTime(time)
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
    CREATE TABLE IF NOT EXISTS metric_key (
      id INTEGER PRIMARY KEY CHECK(id=1),
      secret BLOB NOT NULL
    ) STRICT;
    INSERT OR IGNORE INTO metric_key VALUES(1,randomblob(32));
    CREATE TABLE IF NOT EXISTS metric_bottles (
      tag BLOB PRIMARY KEY, sentAt INTEGER NOT NULL,
      answered INTEGER NOT NULL DEFAULT 0 CHECK(answered IN (0,1))
    ) STRICT, WITHOUT ROWID;
  `)
  // Small sequential IDs are enumerable, so namespace and key them per database.
  // No identity, message body, recipient, or exact time of reply is needed.
  const { secret } = db.prepare('SELECT secret FROM metric_key WHERE id=1').get()
  function tag(id) {
    if (!Number.isSafeInteger(id) || id < 1) throw new RangeError('信件编号无效')
    return createHmac('sha256', secret)
      .update('two-am/bottle/v3/' + id)
      .digest()
  }
  const begin = db.prepare('INSERT OR IGNORE INTO metric_bottles(tag,sentAt) VALUES (?,?)')
  const answer = db.prepare(
    'UPDATE metric_bottles SET answered=1 WHERE tag=? AND answered=0 AND sentAt<=? AND sentAt>?'
  )
  function sent(id, time) {
    validateTime(time)
    return begin.run(tag(id), time).changes === 1
  }
  function replied(id, time) {
    validateTime(time)
    return answer.run(tag(id), time, time - responseWindow).changes === 1
  }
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
  return { record, sent, replied }
}

function total(n, target) {
  return { n, target, status: n >= target ? 'met' : 'below' }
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
  db.exec('SAVEPOINT read_metrics')
  try {
    return aggregate(db, time, today)
  } finally {
    db.exec('RELEASE read_metrics')
  }
}

function aggregate(db, time, today) {
  // A v2 read-only backup has no attribution records. Never reconstruct them from private letters.
  const hasBottles = db
    .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='metric_bottles'")
    .get()
  const bottles = hasBottles
    ? db
        .prepare(
          `
    SELECT COUNT(*) FILTER(WHERE sentAt<=$cutoff) AS mature,
           COUNT(*) FILTER(WHERE sentAt<=$cutoff AND answered=1) AS answered,
           COUNT(*) FILTER(WHERE sentAt>$cutoff) AS pending
    FROM metric_bottles WHERE sentAt<=$time
  `
        )
        .get({ time, cutoff: time - responseWindow })
    : { mature: 0, answered: 0, pending: 0 }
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
    SELECT start, COUNT(*) AS total, COUNT(*) FILTER(WHERE start IS NOT NULL OR active=0) AS eligible,
      SUM(interacted) AS interactions, SUM(shared) AS shares,
      SUM(EXISTS(SELECT 1 FROM metric_events AS m
        WHERE m.actor=p.actor AND m.event='active' AND m.day=p.start+1)) AS nextDay,
      SUM(EXISTS(SELECT 1 FROM metric_events AS m
        WHERE m.actor=p.actor AND m.event='active' AND m.day=p.start+7)) AS week
    FROM people AS p
    WHERE start IS NOT NULL OR visited=1
    GROUP BY start ORDER BY start DESC
  `
    )
    .all(today)

  let visitors = 0,
    eligibleVisitors = 0,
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
    eligibleVisitors += row.eligible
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
    asOfBeijing: new Date(time + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' '),
    pilotSize,
    visitors: total(visitors, 1000),
    residents: total(residents, 300),
    conversion: rate(residents, eligibleVisitors, 30),
    d1: rate(nextDay, eligible1, 25, residents - eligible1),
    d7: rate(week, eligible7, 10, residents - eligible7),
    interaction: rate(interactions, residents, 30),
    share: rate(shares, residents, 10),
    reply: rate(bottles.answered, bottles.mature, 40, bottles.pending),
    cohorts,
  }
}

// The demonstration owns a separate in-memory connection. There is no path
// parameter and it cannot seed the live service. Numbers are designed fixtures.
export function demoReport({ pilot = false } = {}) {
  const db = new DatabaseSync(':memory:')
  const time = Date.parse('2026-12-12T12:00:00+08:00')
  try {
    const { record, sent, replied } = openMetrics(db)
    // Days ago, admissions, D1 returns, D7 returns, interactions, share intents.
    const groups = pilot
      ? [[12, 300, 75, 30, 90, 30]]
      : [
          [16, 35, 10, 5, 12, 5],
          [12, 30, 8, 1, 11, 5],
          [8, 35, 10, 3, 9, 1],
          [3, 20, 4, 0, 11, 1],
          [1, 10, 3, 0, 4, 1],
          [0, 10, 0, 0, 4, 0],
        ]
    for (const [ago, count, d1, d7, interactions, shares] of groups) {
      const start = time - ago * dayMs
      for (let i = 0; i < (pilot ? 1000 : 70); i++) {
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
    // Half the pending sample already has replies. Neither side of the rate
    // should count it until the entire 168-hour observation window has elapsed.
    for (let i = 1; i <= 120; i++) {
      const start = time - (i <= 100 ? 9 : 2) * dayMs + i * 60000
      sent(i, start)
      if (i <= (pilot ? 40 : 39) || (i > 100 && i <= 110)) replied(i, start + dayMs)
    }
    return { ...report(db, time), source: 'synthetic' }
  } finally {
    db.close()
  }
}
