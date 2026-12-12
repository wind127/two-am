import { DatabaseSync } from 'node:sqlite'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const usage =
  '用法：node scripts/moderate.js list [pending|hidden|dismissed|restored|all] [before] 或 show|hide|restore|dismiss <举报编号>'
function positive(value) {
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error(usage)
  return Number(value)
}

function evidence(db, report) {
  // Resolve only the reported text. The CLI does not reveal the reporter key,
  // the other half of a private conversation, or the identity of either party.
  if (report.kind === 'room') {
    const room = db.prepare('SELECT profile FROM rooms WHERE id=?').get(report.target)
    if (!room) return null
    const { name, message } = JSON.parse(room.profile)
    return { name, message }
  }
  if (report.kind === 'note') {
    return db.prepare('SELECT name,text FROM notes WHERE id=?').get(report.target) ?? null
  }
  if (report.kind === 'lamp' || report.kind === 'radio') {
    return (
      db.prepare('SELECT text FROM porch_posts WHERE kind=? AND id=?').get(report.kind, report.target) ?? null
    )
  }
  const item = db
    .prepare(
      `SELECT
    CASE WHEN sender=? THEN 'reply' ELSE 'bottle' END AS side,
    CASE WHEN sender=? THEN reply ELSE text END AS text
    FROM bottles WHERE id=?`,
    )
    .get(report.reporter, report.reporter, report.target)
  return item ?? null
}

export function moderate(
  db,
  [command = 'list', argument, before, ...rest],
  now = Date.now(),
  inTransaction = false,
) {
  const fields = 'id,kind,target,reason,createdAt,status,reviewedAt'
  if (rest.length) throw new Error(usage)
  if (command === 'list') {
    const filter = argument ?? 'pending'
    if (!['pending', 'hidden', 'dismissed', 'restored', 'all'].includes(filter)) throw new Error(usage)
    const cursor = before === undefined ? Number.MAX_SAFE_INTEGER : positive(before)
    const reports = db
      .prepare(
        `SELECT ${fields} FROM social_reports WHERE id<? AND (status=? OR ?='all') ORDER BY id DESC LIMIT 50`,
      )
      .all(cursor, filter, filter)
    return { reports }
  }
  if (!['show', 'hide', 'restore', 'dismiss'].includes(command) || before !== undefined)
    throw new Error(usage)
  const id = positive(argument)
  const detail = command === 'show'
  if (!inTransaction) db.exec(detail ? 'BEGIN' : 'BEGIN IMMEDIATE')
  try {
    const report = db.prepare(`SELECT ${fields},reporter FROM social_reports WHERE id=?`).get(id)
    if (!report) throw new Error('未找到这条举报')
    const { kind, target, status, reporter, ...summary } = report
    let result
    if (detail) {
      result = { ...summary, kind, target, status, currentContent: evidence(db, report) }
    } else {
      if (status !== (command === 'restore' ? 'hidden' : 'pending')) throw new Error('当前状态不允许该操作')
      let changes
      if (command === 'dismiss') {
        changes = db
          .prepare("UPDATE social_reports SET status='dismissed',reviewedAt=? WHERE id=?")
          .run(now, id)
      } else if (command === 'hide') {
        if (!evidence(db, report)) throw new Error('内容已移除，可忽略该举报')
        db.prepare('INSERT INTO social_hidden(kind,target) VALUES(?,?)').run(kind, target)
        changes = db
          .prepare(
            "UPDATE social_reports SET status='hidden',reviewedAt=? WHERE kind=? AND target=? AND status='pending'",
          )
          .run(now, kind, target)
      } else {
        db.prepare('DELETE FROM social_hidden WHERE kind=? AND target=?').run(kind, target)
        changes = db
          .prepare(
            "UPDATE social_reports SET status='restored',reviewedAt=? WHERE kind=? AND target=? AND status='hidden'",
          )
          .run(now, kind, target)
      }
      result = { ok: true, action: command, reportId: id, kind, target, updated: changes.changes }
    }
    if (!inTransaction) db.exec('COMMIT')
    return result
  } catch (err) {
    if (!inTransaction) db.exec('ROLLBACK')
    throw err
  }
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const filename = resolve(process.env.DATA_DIR || './data', 'two-am.sqlite')
  const args = process.argv.slice(2)
  let db
  try {
    if (!existsSync(filename)) throw new Error('未找到数据库，请检查 DATA_DIR')
    db = new DatabaseSync(filename, { readOnly: !['hide', 'dismiss', 'restore'].includes(args[0]) })
    db.exec('PRAGMA busy_timeout=3000')
    console.log(JSON.stringify(moderate(db, args), null, 2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  } finally {
    db?.close()
  }
}
