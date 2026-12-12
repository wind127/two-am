import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { createHouseServer } from '../server.js'

test('local state polling stays responsive with 200 residents and 20 concurrent readers', async t => {
  const profile = {
    name: '暖风', message: '等一盏灯，送来一句晚安。', theme: 0, layout: 1, activity: 2,
    pet: 1, decor: 1, avatar: 0, music: 0,
  }
  const residents = 200, concurrency = 20, rounds = 10
  const seeds = Array.from({ length: 18 }, (_, i) => ({ ...profile, id: i + 1, lit: true, demo: true }))
  const time = Date.parse('2026-12-13T01:30:00+08:00')
  const server = createHouseServer({ database: ':memory:', seeds, now: () => time, trustProxy: true })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = 'http://127.0.0.1:' + server.address().port + '/api/'
  const cookies = []
  async function join(i) {
    const response = await fetch(base + 'room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Real-IP': '192.0.2.' + (i + 1) },
      body: JSON.stringify({ ...profile, name: profile.name + i }),
    })
    assert.equal(response.status, 200)
    const { id } = await response.json()
    cookies.push({ id, cookie: response.headers.get('set-cookie').split(';')[0] })
  }
  for (let i = 0; i < residents; i += concurrency) {
    await Promise.all(Array.from({ length: concurrency }, (_, j) => join(i + j)))
  }
  const samples = []
  async function read({ id, cookie }) {
    const start = performance.now()
    const response = await fetch(base + 'state', { headers: { Cookie: cookie } })
    const data = await response.json()
    samples.push(performance.now() - start)
    assert.equal(response.status, 200)
    assert.equal(data.me, id)
    assert.equal(data.rooms.length, residents + seeds.length)
    assert.equal(data.online, residents)
  }
  await Promise.all(cookies.slice(0, concurrency).map(read)) // warm-up
  samples.length = 0
  for (let i = 0; i < rounds; i++) {
    await Promise.all(cookies.slice(i * concurrency, (i + 1) * concurrency).map(read))
  }
  samples.sort((a, b) => a - b)
  assert.equal(samples.length, rounds * concurrency)
  const p = q => samples[Math.ceil(samples.length * q) - 1]
  t.diagnostic('n=' + samples.length + ' p50=' + p(.5).toFixed(1) +
    'ms p95=' + p(.95).toFixed(1) + 'ms max=' + p(1).toFixed(1) + 'ms')
  assert.ok(p(.95) < 1_000, 'local state polling p95 must be below one second')
})
