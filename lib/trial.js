import { createHash, timingSafeEqual } from 'node:crypto'

const windowMs = 60_000
const attempts = 8
const capacity = 4096
const account = Buffer.from('night:')

function authorized(header, expected) {
  const encoded = /^Basic +([a-z0-9+/]+={0,2})$/i.exec(header)?.[1]
  if (!encoded || encoded.length > 512) return false
  const pair = Buffer.from(encoded, 'base64')
  if (pair.length <= account.length || !pair.subarray(0, account.length).equals(account))
    return false
  const actual = createHash('sha256').update(pair.subarray(account.length)).digest()
  return timingSafeEqual(actual, expected)
}

function deny(req, res, retry) {
  req.resume()
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  if (retry) {
    res.setHeader('Retry-After', String(retry))
    res.writeHead(429)
    res.end('尝试次数过多，请稍后再试。\nToo many attempts. Please try again later.')
  } else {
    res.setHeader('WWW-Authenticate', 'Basic realm="Night Apartments pilot", charset="UTF-8"')
    res.writeHead(401)
    res.end('试住期间，请输入邀请凭据。\nEnter the sign-in details from your invitation.')
  }
  return false
}

// A single cohort password, independent of the room cookie. Never keep an
// Authorization header in the limiter or issue a second authentication cookie.
export function trialGate(hash, origin) {
  if (hash == null || hash === '') return () => true
  if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/i.test(hash))
    throw new Error('PILOT_HASH 应为 64 位十六进制 SHA-256 摘要')
  if (!origin || !origin.startsWith('https://') || new URL(origin).origin !== origin)
    throw new Error('启用 PILOT_HASH 需要 HTTPS 的 PUBLIC_ORIGIN')
  const expected = Buffer.from(hash, 'hex')
  const failures = new Map()
  let sweep = 0
  return (req, res, ip, now) => {
    if (req.method === 'GET' && req.url.split('?', 1)[0] === '/healthz') return true
    if (now >= sweep) {
      for (const [key, slot] of failures) if (slot.until <= now) failures.delete(key)
      sweep = now + 10_000
    }
    const old = failures.get(ip)
    const active = old && old.until > now
    if (active && old.n >= attempts) return deny(req, res, Math.ceil((old.until - now) / 1000))
    const header = req.headers.authorization
    // First visits trigger a browser challenge, not a failed password guess.
    if (!header) return deny(req, res)
    if (authorized(header, expected)) return true
    if (active) old.n++
    else if (old || failures.size < capacity) failures.set(ip, { n: 1, until: now + windowMs })
    else return deny(req, res, 10)
    return deny(req, res)
  }
}
