import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import {
  backupDatabase,
  restoreBackup,
  scheduleBackups,
  verifyDatabase,
  privatePath,
} from '../scripts/backup.js'
import { openMetrics, report } from '../lib/metrics.js'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'two-am-restore-'))
  const database = join(root, 'two-am.sqlite')
  const dir = join(root, 'backups')
  const db = new DatabaseSync(database)
  t.after(() => db.close())
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA wal_autocheckpoint=0;
    PRAGMA foreign_keys=ON;
    CREATE TABLE rooms(id INTEGER PRIMARY KEY,owner TEXT);
    CREATE TABLE notes(id INTEGER PRIMARY KEY,room INTEGER REFERENCES rooms(id),text TEXT);
    CREATE TABLE snapshots(date TEXT,payload TEXT);
    CREATE TABLE future_feature(id INTEGER PRIMARY KEY,payload BLOB);
    INSERT INTO rooms VALUES(19,'room-owner');
    INSERT INTO notes VALUES(101,19,'月亮在窗边');
    INSERT INTO snapshots VALUES('2026-12-10','{}');
    INSERT INTO future_feature VALUES(1,zeroblob(768000));
  `)
  openMetrics(db).record('one', 'join', Date.parse('2026-12-10T12:00:00+08:00'))
  return { root, database, dir, db }
}

test('WAL backup captures committed rows and restores a standalone, complete database to a new directory', async (t) => {
  const { root, database, dir, db } = fixture(t)
  assert.ok(existsSync(database + '-wal'))
  db.exec("BEGIN; INSERT INTO notes VALUES(102,19,'uncommitted')")
  const first = await backupDatabase(database, dir)
  assert.equal(first.ok, true)
  assert.equal(first.notes, 1)
  db.exec('COMMIT')
  const second = await backupDatabase(database, dir)
  assert.notEqual(first.path, second.path)
  assert.equal(second.notes, 2)
  assert.equal(verifyDatabase(first.path).notes, 1)
  assert.deepEqual(
    readdirSync(dir)
      .map((name) => join(dir, name))
      .sort(),
    [first.path, second.path].sort()
  )
  const out = join(root, 'restored')
  const restored = await restoreBackup(first.path, out)
  assert.equal(restored.notes, 1)
  const copy = new DatabaseSync(restored.path, { readOnly: true })
  t.after(() => copy.close())
  assert.equal(copy.prepare('SELECT text FROM notes').get().text, '月亮在窗边')
  assert.equal(copy.prepare('SELECT owner FROM rooms').get().owner, 'room-owner')
  assert.equal(copy.prepare('SELECT length(payload) AS bytes FROM future_feature').get().bytes, 768000)
  assert.equal(report(copy, Date.parse('2026-12-12T00:00:00Z')).residents.n, 1)
  assert.equal(copy.prepare('PRAGMA journal_mode').get().journal_mode, 'delete')
  await assert.rejects(restoreBackup(second.path, out), /全新目录/)
  assert.equal(verifyDatabase(database).notes, 2)
})

test('invalid, unrelated or foreign-key broken files fail verification before restore', async (t) => {
  const { root, db, database } = fixture(t)
  const bad = join(root, 'not-db.sqlite')
  writeFileSync(bad, 'not SQLite')
  assert.throws(() => verifyDatabase(bad))
  const unrelated = join(root, 'empty.sqlite')
  new DatabaseSync(unrelated).close()
  assert.throws(() => verifyDatabase(unrelated), /缺少/)
  db.exec('PRAGMA foreign_keys=OFF; INSERT INTO notes VALUES (110,99,NULL)')
  assert.throws(() => verifyDatabase(database), /外键/)
  const out = join(root, 'new')
  await assert.rejects(restoreBackup(database, out), /外键/)
  assert.equal(existsSync(out), false)
  assert.throws(() => privatePath(join(import.meta.dirname, '../public/copies')), /public/)
})

test('scheduled backups are opt-in and stop waits for the active run without deleting earlier files', async (t) => {
  const { dir, database } = fixture(t)
  const off = scheduleBackups({ database, dir: '' })
  assert.equal(off.enabled, false)
  await off.stop()
  assert.equal(existsSync(dir), false)
  assert.throws(() => scheduleBackups({ database, dir, intervalHours: 0 }), /168/)
  const info = [],
    errors = []
  const logger = { info: (msg, p) => info.push(p), error: (msg, detail) => errors.push(detail) }
  const task = scheduleBackups({ database, dir, intervalHours: 1, logger })
  assert.equal(task.enabled, true)
  await task.stop()
  assert.equal(info.length, 1)
  assert.equal(verifyDatabase(info[0]).rooms, 1)
  assert.deepEqual(errors, [])
  const missing = scheduleBackups({ database: join(dir, 'missing.sqlite'), dir, logger })
  await missing.stop()
  assert.equal(errors.length, 1)
  assert.equal(readdirSync(dir).length, 1)
})
