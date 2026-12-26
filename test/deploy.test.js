import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createHouseServer } from '../server.js'
import { privatePath } from '../scripts/backup.js'

test('发布配置拒绝错误的站点地址与静态目录中的私有文件', () => {
  for (const publicOrigin of [
    'file:///tmp',
    'https://name@example.test',
    'https://example.test/x',
    'https://example.test/?a=1',
  ]) {
    assert.throws(() => createHouseServer({ database: ':memory:', publicOrigin }), /PUBLIC_ORIGIN/)
  }
  assert.throws(() => privatePath('public/archive/data.sqlite'), /public/)
})

test('容器清单包含运行入口、审核及备份依赖，仅在本机映射端口', () => {
  const file = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8')
  const docker = file('Dockerfile')
  // Railway mounts the service volume itself and rejects VOLUME instructions.
  const railway = file('Dockerfile.railway')
  assert.doesNotMatch(railway, /^\s*VOLUME\b/im)
  assert.equal(railway, docker.replace('VOLUME ["/var/lib/two-am"]\n', ''))
  const allow = file('.dockerignore')
  const compose = file('compose.yaml')
  for (const tool of ['backup', 'moderate', 'metrics', 'night-metrics']) {
    const path = 'scripts/' + tool + '.js'
    assert.ok(docker.includes(path))
    assert.ok(allow.split(/\r?\n/).includes('!' + path))
  }
  assert.match(docker, /USER node/)
  assert.ok(docker.includes('CMD ["node", "server.js"]'))
  assert.ok(!allow.includes('!scripts/seeds.js'))
  assert.ok(docker.includes('/healthz'))
  assert.ok(compose.includes('127.0.0.1:${TWO_AM_PORT:-3000}:3000'))
  assert.ok(compose.includes('BACKUP_DIR: /var/lib/two-am/db/backups'))
})

test('健康端点不颁发身份，HTTPS 配置下空白浏览器可以入住且无法下载私有文件', async (t) => {
  const origin = 'https://night.example.test'
  const server = createHouseServer({ database: ':memory:', publicOrigin: origin })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    server.closeAllConnections()
  })
  const url = 'http://127.0.0.1:' + server.address().port
  const ping = await fetch(url + '/healthz')
  assert.deepEqual(await ping.json(), { ok: true })
  assert.equal(ping.headers.get('set-cookie'), null)
  for (const path of [
    '/data/two-am.sqlite',
    '/data/backups/db.sqlite',
    '/scripts/moderate.js',
    '/scripts/seeds.js',
    '/seeds.js',
    '/docs/metrics-demo.html',
    '/api/metrics',
    '/api/moderate',
  ]) {
    assert.equal((await fetch(url + path)).status, 404, path)
  }
  const first = await fetch(url + '/api/state')
  assert.deepEqual((await first.json()).rooms, [])
  const key = first.headers.get('set-cookie')
  assert.match(key, /; Secure/)
  const cookie = key.split(';')[0]
  const room = {
    name: '试住',
    message: '',
    theme: 0,
    layout: 0,
    activity: 1,
    pet: 0,
    avatar: 1,
    music: 1,
    decor: 0,
    expectedId: null,
  }
  const post = (source) =>
    fetch(url + '/api/room', {
      method: 'POST',
      headers: { cookie, origin: source, 'Content-Type': 'application/json' },
      body: JSON.stringify(room),
    })
  assert.equal((await post('http://night.example.test')).status, 403)
  const id = (await (await post(origin)).json()).id
  assert.equal(id, 1)
  assert.equal((await fetch(url + '/api/bottles?expectedId=2', { headers: { cookie } })).status, 409)
  assert.equal((await fetch(url + '/api/bottles?expectedId=1', { headers: { cookie } })).status, 200)
})
