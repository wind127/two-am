// Deliberately separate from the public HTTP listener. No admin cookies or credentials on the site.
import { randomBytes, createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { privatePath } from './backup.js'
import { moderate } from './moderate.js'
import { report } from '../lib/metrics.js'
import { htmlReport } from './metrics.js'
import { summarizeNight } from '../lib/night-metrics.js'
import { htmlNight } from './night-metrics.js'

const page = readFileSync(new URL('./ops.html', import.meta.url))
const code = readFileSync(new URL('./ops-client.js', import.meta.url))
const version = (row) => createHash('sha256').update(JSON.stringify(row)).digest('hex')
const oneHour = 3600_000

export function createDesk(db, now = Date.now) {
  const key = randomBytes(32).toString('base64url')
  const expires = now() + 8 * oneHour
  const server = createServer({ requestTimeout: 5000, headersTimeout: 5000 }, async (req, res) => {
    function send(status, body, type) {
      res.writeHead(status, {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Type': (type || 'application/json') + '; charset=utf-8',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy':
          "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      })
      res.end(type ? body : JSON.stringify(body))
    }
    const fail = (status, error) => send(status, { error })
    const host = '127.0.0.1:' + server.address().port
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== 'http://' + host) ||
      (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site']))
    )
      return fail(403, '仅接受本机后台请求')
    if (req.method === 'GET' && req.url === '/') return send(200, page, 'text/html')
    if (req.method === 'GET' && req.url === '/client.js') return send(200, code, 'text/javascript')
    if (req.headers.authorization !== 'Bearer ' + key || now() >= expires)
      return fail(401, '请用终端里的完整链接打开。链接过期后重启后台。')
    try {
      if (req.method === 'GET' && req.url === '/dashboard') {
        db.exec('BEGIN')
        try {
          const time = now()
          const night = htmlNight(summarizeNight(db, time))
          const calendar = htmlReport(report(db, time))
          const pending = db
            .prepare("SELECT count(*) AS n FROM social_reports WHERE status='pending'")
            .get().n
          send(200, { night, calendar, pending })
        } finally {
          db.exec('ROLLBACK')
        }
        return
      }
      if (req.method !== 'POST' || req.url !== '/review') return fail(404, '没有这个操作')
      if (req.headers.origin !== 'http://' + host || req.headers['content-type'] !== 'application/json')
        return fail(403, '请在本机后台操作')
      let size = 0
      const parts = []
      for await (const part of req.iterator({ destroyOnReturn: false })) {
        size += part.length
        if (size > 1024) {
          req.resume()
          return fail(413, '请求过长')
        }
        parts.push(part)
      }
      const body = JSON.parse(Buffer.concat(parts).toString('utf8'))
      const { action, id, filter, before, revision } = body
      if (action === 'list') return send(200, moderate(db, ['list', filter, before]))
      if (!Number.isSafeInteger(id) || id < 1) return fail(400, '编号错误')
      const args = ['show', String(id)]
      if (action === 'show') {
        const row = moderate(db, args)
        return send(200, { ...row, revision: version(row) })
      }
      if (!['hide', 'restore', 'dismiss'].includes(action)) return fail(400, '未知操作')
      // Read and decide under one SQLite write lock, including changes by other processes.
      db.exec('BEGIN IMMEDIATE')
      try {
        const current = moderate(db, args, now(), true)
        if (revision !== version(current)) {
          db.exec('ROLLBACK')
          return fail(409, '内容或状态已有变化，请刷新后重新查看。')
        }
        const result = moderate(db, [action, String(id)], now(), true)
        db.exec('COMMIT')
        return send(200, result)
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    } catch {
      fail(400, '没有完成操作，请重新加载并核对举报状态。')
    }
  })
  return { server, key }
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const file = privatePath(resolve(process.env.DATA_DIR || 'data', 'two-am.sqlite'))
  if (!existsSync(file)) throw new Error('请先启动多人版，再用同一个 DATA_DIR 启动后台。')
  const db = new DatabaseSync(file)
  db.exec('PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON')
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='porch_posts'").get())
    throw new Error('请先升级到 4.0')
  const { server, key } = createDesk(db)
  server.listen(0, '127.0.0.1', () => {
    console.log('本机私有后台 · 链接 8 小时有效，请勿外传。Ctrl+C 退出。')
    console.log('http://127.0.0.1:' + server.address().port + '/#' + key)
  })
  for (const event of ['SIGINT', 'SIGTERM']) process.once(event, () => server.close())
  server.on('close', () => db.close())
}
