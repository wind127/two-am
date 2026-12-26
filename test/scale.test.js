import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { seeds } from '../scripts/seeds.js'
import { createHouseServer } from '../server.js'

test('500 live rooms with unread notes and thanks: 25 concurrent state reads stay within 500 ms p95', async (t) => {
  const total = 500, width = 25
  // Freeze only the server clock so all leases remain live even on slow CI.
  // Measure requests on a monotonic real clock, including JSON decoding.
  const time = Date.parse('2026-12-13T01:30:00+08:00')
  const server = createHouseServer({ database: ':memory:', seeds, now: () => time, trustProxy: true })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const url = 'http://127.0.0.1:' + server.address().port + '/api/'
  const clients = Array.from({ length: total }, (_, i) => ({
    name: '暖风' + i,
    headers: {
      // Documentation-only addresses. The proxy is simulated solely on loopback.
      'X-Real-IP': (i < 250 ? '192.0.2.' : '198.51.100.') + (1 + i % 250),
      'Content-Type': 'application/json',
    },
    inbox: 0, echoes: 0,
  }))
  const profile = {
    theme: 0, layout: 1, activity: 2, pet: 1, decor: 1, avatar: 0, music: 0,
    message: '等一盏灯，送来一句晚安。',
  }
  async function post(client, path, body) {
    const res = await fetch(url + path, {
      method: 'POST', headers: client.headers, body: JSON.stringify(body),
    })
    const data = await res.json()
    assert.equal(res.status, 200, path)
    if (path === 'room') client.headers.Cookie = res.headers.get('set-cookie').split(';')[0]
    return data
  }
  async function batch(action) {
    for (let offset = 0; offset < total; offset += width)
      await Promise.all(clients.slice(offset, offset + width).map(action))
  }
  await batch(async (client) => {
    client.id = (await post(client, 'room', { ...profile, name: client.name })).id
  })
  assert.equal(new Set(clients.map((c) => c.id)).size, total)

  // Seed 25 queues through the same APIs a browser uses, without assuming
  // that simultaneous HTTP writes will complete in request order.
  const authors = new Map()
  const lamp = { kind: 'lamp', night: '2026-12-12' }
  await Promise.all(clients.slice(0, width).map(async (a) => {
    const data = await post(a, 'porch/post', { ...lamp, expectedId: a.id, text: '给路过的人' })
    authors.set(data.mine.lamp.id, a)
  }))
  await Promise.all(clients.slice(width, 2 * width).map(async (b) => {
    const body = { ...lamp, expectedId: b.id }
    const { lamp: received } = await post(b, 'porch/pick', body)
    const a = authors.get(received.id)
    assert.ok(a)
    authors.delete(received.id)
    await post(b, 'porch/thank', { ...body, id: received.id })
    a.inbox = (await post(b, 'notes', { id: a.id, text: '灯很暖。' })).id
    a.echoes = 2
  }))
  assert.equal(authors.size, 0)

  const samples = []
  async function state(client) {
    const start = performance.now()
    const res = await fetch(url + 'state', { headers: client.headers })
    const data = await res.json()
    samples.push(performance.now() - start)
    assert.equal(res.status, 200)
    assert.equal(data.me, client.id)
    assert.equal(data.rooms.length, total + seeds.length)
    assert.equal(data.online, total)
    const own = data.rooms.find((r) => r.id === data.me)
    assert.equal(own.name, client.name)
    assert.equal(own.lit, true)
    assert.equal(data.echoes, client.echoes)
    assert.equal(data.inbox, client.inbox)
  }
  await Promise.all(clients.slice(0, width).map(state))
  samples.length = 0
  await batch(state)
  samples.sort((a, b) => a - b)
  assert.equal(samples.length, total)
  const p = (q) => samples[Math.ceil(total * q) - 1]
  t.diagnostic(`n=${total} concurrency=${width} p50=${p(.5).toFixed(1)}ms p95=${p(.95).toFixed(1)}ms max=${p(1).toFixed(1)}ms`)
  assert.ok(p(.95) <= 500, 'local state polling must meet the 500 ms p95 target')
})
