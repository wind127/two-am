import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, realpathSync, renameSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'

// Prevent accidental publication, including paths routed through a symbolic link.
// Check the existing ancestor before creating the destination.
export function privatePath(path) {
  const root = realpathSync(resolve(import.meta.dirname, '../public'))
  let current = resolve(path)
  while (!existsSync(current)) {
    const parent = dirname(current)
    if (parent === current) throw new Error('无法解析目标目录')
    current = parent
  }
  const tail = relative(root, realpathSync(current))
  if (!isAbsolute(tail) && tail !== '..' && !tail.startsWith('..' + sep)) {
    throw new Error('请将数据库、备份和统计报告放到 public 目录之外')
  }
  return resolve(path)
}

function reader(path) {
  if (!existsSync(path)) throw new Error('数据库不存在，请先启动夜猫公寓')
  const db = new DatabaseSync(path, { readOnly: true })
  db.exec('PRAGMA busy_timeout=5000; PRAGMA trusted_schema=OFF; PRAGMA query_only=ON')
  return db
}

export function verifyDatabase(path) {
  const db = reader(path)
  try {
    const checks = db.prepare('PRAGMA integrity_check').all()
    if (checks.length !== 1 || checks[0].integrity_check !== 'ok') throw new Error('数据库完整性校验失败')
    if (db.prepare('PRAGMA foreign_key_check').get()) throw new Error('数据库外键校验失败')
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()
    const required = ['rooms', 'notes', 'snapshots']
    if (!required.every((name) => tables.some((t) => t.name === name))) throw new Error('缺少公寓数据表')
    const counts = required.map((name) => [name, db.prepare('SELECT COUNT(*) AS n FROM ' + name).get().n])
    return { ok: true, ...Object.fromEntries(counts) }
  } finally {
    db.close()
  }
}

async function copyVerified(database, path) {
  const work = path + '.' + randomUUID() + '.partial'
  const db = reader(database)
  try {
    await backup(db, work, { rate: 128 })
  } finally {
    db.close()
  }
  // An online source may be using WAL. Finalize a single-file artifact that can
  // be transported independently and verified from a read-only location.
  const file = new DatabaseSync(work)
  try {
    const mode = file.prepare('PRAGMA journal_mode=DELETE').get().journal_mode
    if (mode !== 'delete') throw new Error('备份未能合并日志')
  } finally {
    file.close()
  }
  const result = verifyDatabase(work)
  if (existsSync(path)) throw new Error('目标文件已存在，请更换新目录')
  renameSync(work, path)
  return { path, ...result }
}

export async function backupDatabase(database, dir) {
  const folder = privatePath(dir)
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  return copyVerified(database, join(folder, 'two-am-' + stamp + '-' + randomUUID() + '.sqlite'))
}

export async function restoreBackup(file, dir) {
  const folder = privatePath(dir)
  if (existsSync(folder)) throw new Error('恢复仅支持全新目录，请勿覆盖已有数据')
  verifyDatabase(file)
  mkdirSync(folder, { mode: 0o700 })
  return copyVerified(file, join(folder, 'two-am.sqlite'))
}

export function scheduleBackups({
  database,
  dir = process.env.BACKUP_DIR,
  intervalHours = Number(process.env.BACKUP_INTERVAL_HOURS || 24),
  logger = console,
}) {
  if (!dir?.trim()) return { enabled: false, stop() {} }
  if (!Number.isInteger(intervalHours) || intervalHours < 1 || intervalHours > 168) {
    throw new RangeError('BACKUP_INTERVAL_HOURS 须为 1 到 168 之间的整数')
  }
  privatePath(dir)
  let running = null
  function run() {
    if (running) return running
    running = backupDatabase(database, dir)
      .then((result) => logger.info('已生成校验通过的备份', result.path))
      .catch((error) => logger.error('公寓自动备份失败', error.message))
      .finally(() => {
        running = null
      })
    return running
  }
  const timer = setInterval(run, intervalHours * 3600000)
  timer.unref()
  run()
  return {
    enabled: true,
    stop() {
      clearInterval(timer)
      return running
    },
  }
}

async function main(args) {
  const data = resolve(process.env.DATA_DIR || './data')
  if (!args.length)
    return backupDatabase(join(data, 'two-am.sqlite'), process.env.BACKUP_DIR || join(data, 'backups'))
  if (args[0] === '--verify' && args.length === 2) return verifyDatabase(args[1])
  if (args[0] === '--restore' && args.length === 3) return restoreBackup(args[1], args[2])
  throw new Error('用法 node scripts/backup.js [--verify 备份文件 | --restore 备份文件 全新目录]')
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  try {
    console.log(JSON.stringify(await main(process.argv.slice(2)), null, 2))
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
