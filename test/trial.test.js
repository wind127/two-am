import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createHash, randomBytes } from 'node:crypto'
import { createHouseServer } from '../server.js'
import { trialGate } from '../lib/trial.js'

const publicOrigin = 'https://pilot.example.test'
const options = { database: ':memory:', seeds: [], publicOrigin }
const password = randomBytes(32).toString('base64url')
const hash = createHash('sha256').update(password).digest('hex')
const basic = (user, value) => 'Basic ' + Buffer.from(user + ':' + value).toString('base64')
const credential = basic('night', password)

async function setup(t, extra = {}) {
  let clock = Date.parse('2026-12-12T01:30:00+08:00')
  const server = createHouseServer({ ...options, pilotHash: hash, now: () => clock, ...extra })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const base = 'http://127.0.0.1:' + server.address().port
  return {
    fetch(path, auth, init = {}) {
      const headers = new Headers(init.headers)
      if (auth) headers.set('Authorization', auth)
      return fetch(base + path, { ...init, headers })
    },
    advance(ms) {
      clock += ms
    },
  }
}

test('pilot configuration defaults to off and malformed credentials or a missing HTTPS origin stop startup', async (t) => {
  for (const pilotHash of [' ', hash.slice(1), hash + 'f', 'x'.repeat(64), 1])
    assert.throws(() => trialGate(pilotHash, publicOrigin), /PILOT_HASH/)
  for (const origin of [undefined, '', 'http://pilot.example.test', 'http://localhost'])
    assert.throws(() => createHouseServer({ ...options, pilotHash: hash, publicOrigin: origin }), /PUBLIC_ORIGIN/)
  const open = await setup(t, { pilotHash: '', publicOrigin: null })
  const state = await open.fetch('/api/state')
  assert.equal(state.status, 200)
  assert.deepEqual((await state.json()).rooms, [])
})

test('only GET healthz is exempt; trial challenges run before files, session creation or writes', async (t) => {
  const pilot = await setup(t)
  const health = await pilot.fetch('/healthz')
  assert.deepEqual(await health.json(), { ok: true })
  for (const [path, method] of [
    ['/', 'GET'], ['/index.html', 'HEAD'], ['/style.css', 'GET'], ['/radio/1.wav', 'GET'],
    ['/api/state', 'GET'], ['/api/room', 'POST'], ['/api/observation', 'GET'],
    ['/no-such-file', 'GET'], ['/healthz', 'POST'], ['/api/notes/1', 'DELETE'],
  ]) {
    const response = await pilot.fetch(path, null, { method })
    assert.equal(response.status, 401, path)
    assert.match(response.headers.get('www-authenticate'), /^Basic realm=/)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(response.headers.get('set-cookie'), null)
    const body = await response.text()
    for (const secret of [password, hash, credential]) assert.equal(body.includes(secret), false)
  }
  const entry = await pilot.fetch('/api/state', credential)
  assert.equal(entry.status, 200)
  assert.deepEqual((await entry.json()).rooms, [])
})

test('pilot credentials apply per request, independently of the cookie and the write origin check', async (t) => {
  const pilot = await setup(t, { pilotHash: hash.toUpperCase() })
  for (const auth of [basic('wrong', password), basic('night', 'bad'), 'Basic ?', 'Bearer token'])
    assert.equal((await pilot.fetch('/', auth)).status, 401)
  for (const path of ['/', '/style.css', '/radio/1.wav']) {
    const resource = await pilot.fetch(path, credential)
    assert.equal(resource.status, 200)
    assert.equal(resource.headers.get('cache-control'), 'private, no-store')
    assert.match(resource.headers.get('vary'), /Authorization/i)
    await resource.arrayBuffer()
  }
  const entry = await pilot.fetch('/api/state', credential)
  const cookie = entry.headers.get('set-cookie').split(';')[0]
  assert.match(cookie, /^twoam=/)
  assert.equal((await pilot.fetch('/api/state', null, { headers: { cookie } })).status, 401)
  const visit = (origin) => pilot.fetch('/api/event', credential, {
    method: 'POST',
    headers: { origin, cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ event: 'visit' }),
  })
  assert.equal((await visit('https://different.example.test')).status, 403)
  assert.equal((await visit(publicOrigin)).status, 200)
})

test('eight incorrect credentials temporarily throttle one pilot address without blocking the health check', async (t) => {
  const pilot = await setup(t, { trustProxy: true })
  const here = { headers: { 'x-real-ip': '192.0.2.1' } }
  const next = { headers: { 'x-real-ip': '192.0.2.2' } }
  for (let n = 0; n < 8; n++)
    assert.equal((await pilot.fetch('/', basic('night', 'incorrect'), here)).status, 401)
  const denied = await pilot.fetch('/api/state', credential, here)
  assert.equal(denied.status, 429)
  assert.equal(denied.headers.get('retry-after'), '60')
  assert.equal(denied.headers.get('set-cookie'), null)
  assert.equal((await pilot.fetch('/healthz', null, here)).status, 200)
  assert.equal((await pilot.fetch('/api/state', credential, next)).status, 200)
  pilot.advance(59_999)
  assert.equal((await pilot.fetch('/', credential, here)).headers.get('retry-after'), '1')
  pilot.advance(1)
  assert.equal((await pilot.fetch('/api/state', credential, here)).status, 200)
})
