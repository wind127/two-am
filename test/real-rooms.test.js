import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { createHouseServer } from '../server.js'

const profile = {
  name: '窗边的猫', message: '今晚有风', theme: 1, layout: 0, activity: 2,
  pet: 1, decor: 0, avatar: 2, music: 0,
}

// Separate HTTP servers and cookie jars, sharing only an isolated in-memory database.
async function serve(database, options, check) {
  const now = () => Date.parse('2026-12-12T21:00:00+08:00')
  const server = createHouseServer({ database, now, ...options })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  async function api(jar, path, body, status = 200, method = body ? 'POST' : 'GET') {
    const response = await fetch(origin + '/api/' + path, {
      method,
      headers: { Cookie: jar.cookie || '', Origin: origin, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    const cookie = response.headers.get('set-cookie')
    if (cookie) jar.cookie = cookie.split(';')[0]
    const data = await response.json()
    assert.equal(response.status, status, method + ' ' + path)
    return data
  }
  try {
    await check(api, origin)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

// The old CLI injected samples even when createHouseServer itself was called
// without fixtures. Check the actual container command and its on-disk rows.
test('node server.js starts an empty building without inserting sample rows', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'two-am-empty-'))
  const child = spawn(process.execPath, ['server.js'], {
    cwd: new URL('../', import.meta.url),
    env: { DATA_DIR: dir, HOST: '127.0.0.1', PORT: '0', NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
    timeout: 15000,
  })
  const stopped = once(child, 'close')
  t.after(async () => {
    child.kill()
    await stopped
  })
  const output = createInterface({ input: child.stdout })
  const { value: banner } = await output[Symbol.asyncIterator]().next()
  const url = banner?.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
  assert.ok(url, 'server should announce its listening address')
  const state = await (await fetch(url + '/api/state')).json()
  assert.deepEqual(state.rooms, [])
  const db = new DatabaseSync(join(dir, 'two-am.sqlite'), { readOnly: true })
  try {
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM rooms').get().n, 0)
  } finally {
    db.close()
  }
})

test('a fresh default server starts empty and assigns the first real room number', async () => {
  await serve(':memory:', {}, async (api, origin) => {
    const user = {}
    assert.deepEqual((await api(user, 'state')).rooms, [])
    assert.equal((await api(user, 'room', { ...profile, expectedId: null })).id, 1)
    const [first] = (await api({}, 'state')).rooms
    assert.equal(first.id, 1)
    assert.equal(first.demo, false)
    const asset = await fetch(origin + '/seeds.js')
    assert.equal(asset.status, 404)
    await asset.arrayBuffer()
  })
})

test('old ownerless rooms stay in storage but cannot be visited or acted on after restart', async (t) => {
  const database = 'file:' + randomUUID() + '?mode=memory&cache=shared'
  const db = new DatabaseSync(database)
  t.after(() => db.close())
  const resident = {}, guest = {}
  const date = '2026-12-01'
  const capturedAt = Date.parse(date + 'T02:00:00+08:00')
  const sample = { ...profile, name: '旧样本', lit: true }
  const low = { ...profile, name: '一楼的猫', id: 1, knocks: 3, lit: false, demo: false }
  const real = { ...profile, id: 19, knocks: 8, lit: true, demo: false }
  // Old photos can lack the demo flag. Neither a low ID nor the current
  // nickname is enough to identify an ownerless room in such a photo.
  const oldLow = { ...profile, name: '过去的昵称', id: 1, knocks: 2, lit: false }
  const archive = {
    date, capturedAt, online: 3, // Includes two sample lights in the stored counter.
    rooms: [oldLow, { ...sample, id: 4, knocks: 0, demo: true }, { ...sample, id: 18, knocks: 4 }, real],
  }

  // Obtain an actual owner cookie before restarting. The two rows linked to
  // room 18 must survive, even though neither should be reachable over HTTP.
  await serve(database, { seeds: [] }, async (api) => {
    db.prepare("INSERT INTO rooms VALUES (1,'first',?,3)").run(JSON.stringify({ ...profile, name: low.name }))
    db.prepare('INSERT INTO rooms VALUES (4,NULL,?,0)').run(JSON.stringify(sample))
    db.prepare('INSERT INTO rooms VALUES (18,NULL,?,4)').run(JSON.stringify(sample))
    assert.equal((await api(resident, 'room', profile)).id, 19)
    db.exec('UPDATE rooms SET knocks=8 WHERE id=19')
    db.prepare('INSERT INTO notes SELECT 7,18,owner,?,?,? FROM rooms WHERE id=19')
      .run(profile.name, '旧样本的便签', capturedAt)
    db.prepare("INSERT INTO notes VALUES (8,19,'visitor','夜游客','以前的晚安',?)").run(capturedAt)
    db.prepare('INSERT INTO snapshots VALUES (?,?)').run(date, JSON.stringify(archive))
  })
  const rows = () => ['rooms', 'notes', 'snapshots', 'social_blocks', 'social_reports'].map(
    (table) => db.prepare('SELECT * FROM ' + table + ' ORDER BY 1').all()
  )
  const original = rows()

  for (const options of [{ seeds: [] }, {}]) {
    await serve(database, options, async (api) => {
      const lobby = await api(resident, 'state')
      assert.equal(lobby.me, 19)
      assert.equal(lobby.inbox, 8)
      assert.equal(lobby.online, 0)
      assert.deepEqual(lobby.rooms, [low, { ...real, lit: false }])
      assert.deepEqual((await api(guest, 'state')).rooms, lobby.rooms)
      assert.deepEqual(await api(guest, 'snapshot?date=' + date), {
        ...archive, online: 1, rooms: [oldLow, real],
      })
      assert.deepEqual((await api(guest, 'notes?id=1')).notes, [])
      assert.equal((await api(resident, 'notes?id=19')).notes[0].canDelete, true)
      const { notes } = await api(guest, 'notes?id=19')
      assert.deepEqual(notes.map(n => [n.name, n.text, n.canDelete]), [['夜游客', '以前的晚安', false]])

      await api(guest, 'notes?id=18', null, 404)
      await api(resident, 'knock', { id: 18 }, 404)
      await api(resident, 'notes', { id: 18, text: '不应写入' }, 404)
      await api(resident, 'notes/7', null, 404, 'DELETE')
      for (const path of ['report', 'block']) {
        await api(guest, path, { kind: 'room', id: 18 }, 404)
        await api(guest, path, { kind: 'note', id: 7 }, 404)
      }
    })
    assert.deepEqual(rows(), original)
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  }
})
