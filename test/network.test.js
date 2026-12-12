import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createHouseServer } from '../server.js'
import { seeds } from '../public/seeds.js'
import { statSync } from 'node:fs'

async function fixture(t) {
  const server = createHouseServer({ database: ':memory:', seeds })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    server.closeAllConnections()
  })
  const base = 'http://127.0.0.1:' + server.address().port
  return (path, headers = {}, method = 'GET') => fetch(base + path, { method, headers })
}
test('cache validators apply only to static assets and distinguish compressed representations', async (t) => {
  const get = await fixture(t)
  const raw = await get('/app.js', { 'Accept-Encoding': 'gzip;q=0, identity' })
  const zipped = await get('/app.js', { 'Accept-Encoding': 'gzip' })
  assert.equal(raw.headers.get('content-encoding'), null)
  assert.equal(zipped.headers.get('content-encoding'), 'gzip')
  assert.equal(zipped.headers.get('vary'), 'Accept-Encoding')
  assert.equal(await raw.text(), await zipped.text())
  assert.ok(+zipped.headers.get('content-length') < 0.6 * Number(raw.headers.get('content-length')))
  const tag = zipped.headers.get('etag')
  assert.ok(tag)
  assert.notEqual(tag, raw.headers.get('etag'))
  const match = { 'Accept-Encoding': 'gzip', 'If-None-Match': 'W/' + tag }
  const response = await get('/app.js', match)
  assert.equal(response.status, 304)
  assert.equal(await response.text(), '')
  assert.equal((await get('/app.js', { ...match, 'Accept-Encoding': 'identity' })).status, 200)
  const head = await get('/app.js', { 'Accept-Encoding': 'gzip' }, 'HEAD')
  assert.equal(head.headers.get('content-length'), zipped.headers.get('content-length'))
  assert.equal(await head.text(), '')
  for (const path of [
    '/api/state',
    '/api/future',
    '/api/portrait',
    '/api/moods',
    '/api/bottles',
    '/healthz',
  ]) {
    const r = await get(path, { 'If-None-Match': '*' })
    assert.notEqual(r.status, 304)
    assert.equal(r.headers.get('cache-control'), 'no-store')
    assert.equal(r.headers.get('etag'), null)
  }
})

test('first view stays under 120 KiB with gzip including the pixel typeface, without optional features', async (t) => {
  const get = await fixture(t)
  const queue = new Set(['/', '/cat.svg', '/night-type.woff2'])
  let size = 0,
    raw = 0
  for (const path of queue) {
    const res = await get(path, { 'Accept-Encoding': 'gzip' })
    assert.equal(res.status, 200, path)
    size += Number(res.headers.get('content-length'))
    const buffer = Buffer.from(await res.arrayBuffer())
    raw += buffer.length
    if (path === '/' || path.endsWith('.js')) {
      const code = buffer.toString('utf8')
      for (const match of code.matchAll(
        /(?:from ['"]\.\/|(?:href|src)=["'])([a-z0-9.-]+\.(?:js|css|woff2|svg))['"]/g
      ))
        queue.add('/' + match[1])
    }
  }
  const prior = statSync(new URL('../public/fusion.woff2', import.meta.url)).size
  const small = statSync(new URL('../public/night-type.woff2', import.meta.url)).size
  assert.ok(small < prior / 10)
  assert.ok(queue.has('/app.js') && queue.has('/room-interior.js'))
  assert.ok(!queue.has('/diary.js') && !queue.has('/portrait.js') && !queue.has('/fusion.woff2'))
  t.diagnostic(
    'initial static resources=' +
      queue.size +
      ' gzip=' +
      size +
      ' B raw=' +
      raw +
      ' B font=' +
      small +
      ' B (original=' +
      prior +
      ' B)'
  )
  assert.ok(size < 120 * 1024)
})
