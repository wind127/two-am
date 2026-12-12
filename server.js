import { createHash, randomBytes } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { mkdirSync, realpathSync } from 'node:fs'
import { readFile, realpath, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { openHouse, RequestError } from './lib/house.js'
import { trialGate } from './lib/trial.js'
import { renderLoop } from './public/music.js'
import { privatePath, scheduleBackups } from './scripts/backup.js'

const MIME = new Map(
  Object.entries({
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
  }),
)

function headers(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "media-src 'self' blob:",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
    ].join('; '),
  )
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}

// The only shared buffer is the array of *visible* windows. A blocked viewer
// receives a different array. Identity, weather and inbox counters are always fresh.
function stateWriter() {
  const cache = new WeakMap()
  return (req, res, { rooms, ...personal }) => {
    let scene = cache.get(rooms)
    if (!scene) {
      const buffer = Buffer.from(JSON.stringify(rooms))
      scene = { buffer, key: createHash('sha256').update(buffer).digest('base64url') }
      cache.set(rooms, scene)
    }
    const tail = JSON.stringify({ ...personal, sceneKey: scene.key })
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    if (req.headers['x-scene-key'] === scene.key) return res.end(tail)
    res.write('{"rooms":')
    res.write(scene.buffer)
    res.end(',' + tail.slice(1))
  }
}

// Range support for native audio decoders. At most three short, public loops.
const radio = new Map()
function serveMusic(req, res, song, privateTrial) {
  if (!radio.has(song)) radio.set(song, renderLoop(song))
  const wav = radio.get(song)
  const range = req.headers.range
  const part = range?.match(/^bytes=(\d+)-(\d*)$/)
  const start = part ? Number(part[1]) : 0
  const end = part?.[2] ? Math.min(Number(part[2]), wav.length - 1) : wav.length - 1
  if (start > end) {
    res.writeHead(416, { 'Content-Range': 'bytes */' + wav.length })
    return res.end()
  }
  if (part) res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + wav.length)
  res.writeHead(part ? 206 : 200, {
    'Content-Type': 'audio/wav',
    'Accept-Ranges': 'bytes',
    'Content-Length': end - start + 1,
    'Cache-Control': privateTrial ? 'private, no-store' : 'public, max-age=3600',
  })
  res.end(req.method === 'HEAD' ? null : wav.subarray(start, end + 1))
}

async function file(req, res, root, rawPath, head, assets, privateTrial) {
  const path = rawPath === '/' ? '/index.html' : rawPath
  const type = MIME.get(extname(path))
  const missing = new RequestError(404, '页面不存在')
  // Match a small set of path components. Never decode separators, dot segments
  // or Windows drive/stream names. Also check the real target of any symlink.
  if (!type || !/^\/(?:[\w-]+\/)*[\w-][\w.-]*$/.test(path)) throw missing
  try {
    const actual = await realpath(join(root, path))
    if (!actual.startsWith(root + sep)) throw missing
    const info = await stat(actual)
    if (!info.isFile()) throw missing
    let item = assets.get(actual)
    if (!item || item.mtime !== info.mtimeMs || item.size !== info.size) {
      const source = await readFile(actual)
      item = {
        source,
        mtime: info.mtimeMs,
        size: info.size,
        hash: createHash('sha256').update(source).digest('base64url'),
      }
      if (/^text\//.test(type) && source.length > 512) item.gzip = gzipSync(source, { level: 6 })
      assets.set(actual, item)
    }
    const acceptsGzip = (req.headers['accept-encoding'] || '').split(',').some((part) => {
      const [coding, q] = part.trim().split(/\s*;\s*/)
      return coding === 'gzip' && (!q || Number(q.slice(2)) > 0)
    })
    const zipped = acceptsGzip && !!item.gzip
    const data = zipped ? item.gzip : item.source
    const tag = '"' + item.hash + (zipped ? '-gz' : '') + '"'
    res.setHeader('Vary', privateTrial ? 'Authorization, Accept-Encoding' : 'Accept-Encoding')
    res.setHeader('ETag', tag)
    res.setHeader('Cache-Control', privateTrial ? 'private, no-store' : 'public, no-cache')
    if (
      (req.headers['if-none-match'] || '')
        .split(',')
        .some((s) => s.trim().replace(/^W\//, '') === tag || s.trim() === '*')
    ) {
      res.writeHead(304)
      res.end()
      return
    }
    if (zipped) res.setHeader('Content-Encoding', 'gzip')
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': data.length,
    })
    res.end(head ? null : data)
  } catch (error) {
    if (['ENOENT', 'ENOTDIR', 'EACCES'].includes(error.code)) throw missing
    throw error
  }
}

function checkSource(req, origin) {
  const { origin: from, host } = req.headers
  const site = req.headers['sec-fetch-site']
  const same = origin ? from === origin : from === 'http://' + host || from === 'https://' + host
  if ((from && !same) || (site && !['same-origin', 'none'].includes(site))) {
    throw new RequestError(403, '请在本站操作')
  }
}

function session(req, res, origin) {
  let token = req.headers.cookie?.match(/(?:^|;\s*)twoam=([A-Za-z\d_-]{43})(?:;|$)/)?.[1]
  function issue(seconds) {
    const tls =
      req.socket.encrypted || origin?.startsWith('https:') || req.headers.origin?.startsWith('https:')
    // Strict cookies may be omitted on an external navigation to an API URL.
    // Never overwrite an existing room key on such a visit.
    if (['same-origin', 'none', undefined].includes(req.headers['sec-fetch-site'])) {
      res.setHeader(
        'Set-Cookie',
        'twoam=' +
          token +
          '; Path=/; Max-Age=' +
          seconds +
          '; HttpOnly; SameSite=Strict' +
          (tls ? '; Secure' : ''),
      )
    }
  }
  if (!token) {
    token = randomBytes(32).toString('base64url')
    issue(365 * 86400)
  }
  return {
    user: createHash('sha256').update(token).digest('hex'),
    diaryKey: () => createHash('sha256').update('two-am/future/v3/').update(token).digest(),
    renew: () => issue(400 * 86400),
  }
}

async function parseBody(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    throw new RequestError(415, '请使用 JSON 提交')
  }
  const chunks = []
  let length = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length
    if (length > 4096) throw new RequestError(413, '提交的内容过长')
    chunks.push(chunk)
  }
  try {
    const text = new TextDecoder('utf8', { fatal: true }).decode(Buffer.concat(chunks))
    const value = JSON.parse(text)
    if (value && typeof value === 'object' && !Array.isArray(value)) return value
  } catch {
    /* Return a single public error for invalid JSON and malformed UTF-8. */
  }
  throw new RequestError(400, '请求格式有误')
}

export function createHouseServer({
  database,
  seeds,
  assets = join(import.meta.dirname, 'public'),
  now = Date.now,
  publicOrigin,
  trustProxy = false,
  metricsEnabled = true,
  pilotHash,
}) {
  let origin = null
  if (publicOrigin) {
    const url = new URL(publicOrigin)
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.href !== url.origin + '/'
    ) {
      throw new Error('PUBLIC_ORIGIN 应只包含 HTTP 或 HTTPS 协议、主机名和可选端口')
    }
    origin = url.origin
  }
  const gate = trialGate(pilotHash, origin)
  const root = realpathSync(assets)
  const staticFiles = new Map()
  const writeState = stateWriter()
  const house = openHouse(database, seeds)
  const server = createServer({ headersTimeout: 10_000, requestTimeout: 20_000 }, async (req, res) => {
    headers(res)
    try {
      const path = req.url.split('?', 1)[0]
      const method = req.method
      // Only trust an explicitly configured reverse proxy that overwrites X-Real-IP.
      const ip = (trustProxy && req.headers['x-real-ip']) || req.socket.remoteAddress
      if (pilotHash) {
        res.setHeader('Vary', 'Authorization')
        if (!gate(req, res, ip, now())) return
      }
      if (path === '/healthz' && method === 'GET') {
        json(res, 200, { ok: true })
        return
      }
      if (!path.startsWith('/api/')) {
        if (!['GET', 'HEAD'].includes(method)) throw new RequestError(405, '不支持这种请求')
        const song = path.match(/^\/radio\/([123])\.wav$/)
        if (song) return serveMusic(req, res, Number(song[1]), pilotHash)
        await file(req, res, root, path, method === 'HEAD', staticFiles, pilotHash)
        return
      }
      if (!['GET', 'POST', 'DELETE'].includes(method)) throw new RequestError(405, '不支持这种请求')
      if (method !== 'GET') checkSource(req, origin)
      const query = new URLSearchParams(req.url.slice(path.length))
      const body = method === 'POST' ? await parseBody(req) : null
      const { user, diaryKey, renew } = session(req, res, origin)
      if (path === '/api/room' && body && 'expectedId' in body && res.hasHeader('Set-Cookie')) {
        throw new RequestError(409, '请允许本站使用 Cookie，刷新后再入住')
      }
      const measure = metricsEnabled && req.headers['sec-gpc'] !== '1' && req.headers.dnt !== '1'
      const key =
        method === 'POST' && (path === '/api/future' || path === '/api/future/open') ? diaryKey() : undefined
      const data = house.handle({
        method,
        path,
        body,
        query,
        user,
        ip,
        time: now(),
        measure,
        diaryKey: key,
      })
      if (method === 'POST' && path === '/api/future') renew()
      if (method === 'GET' && path === '/api/state') return writeState(req, res, data)
      json(res, 200, data)
    } catch (error) {
      req.resume()
      if (error instanceof RequestError) json(res, error.status, { error: error.message })
      else {
        console.error(error)
        json(res, 500, { error: '夜楼暂时出了点问题，请稍后重试' })
      }
    }
  })
  house.tick(now())
  const timer = setInterval(() => {
    try {
      house.tick(now())
    } catch (error) {
      console.error('Snapshot failed', error)
    }
  }, 10_000)
  timer.unref()
  server.on('close', () => {
    clearInterval(timer)
    house.close()
  })
  return server
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const { seeds } = await import('./public/seeds.js')
  const { HOST = '127.0.0.1', PORT = '3000', DATA_DIR = './data', PUBLIC_ORIGIN, TRUST_PROXY } = process.env
  const dir = privatePath(DATA_DIR)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const database = privatePath(join(dir, 'two-am.sqlite'))
  const server = createHouseServer({
    database,
    seeds,
    publicOrigin: PUBLIC_ORIGIN,
    trustProxy: TRUST_PROXY === '1',
    metricsEnabled: process.env.METRICS !== '0',
    pilotHash: process.env.PILOT_HASH,
  })
  const backups = scheduleBackups({ database })
  server.on('close', () => backups.stop())
  server.listen(Number(PORT), HOST, () => {
    console.log('Two AM · http://' + HOST + ':' + server.address().port)
  })
  for (const event of ['SIGINT', 'SIGTERM']) process.once(event, () => server.close())
}
