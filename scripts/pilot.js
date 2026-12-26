// Loopback-only rehearsal. No deployment credentials, public endpoints, browser profile or production data.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash, randomBytes, X509Certificate } from 'node:crypto'
import { once } from 'node:events'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createHouseServer } from '../server.js'
import { seeds } from './seeds.js'
import { report } from '../lib/metrics.js'
import { backupDatabase, privatePath, restoreBackup, verifyDatabase } from './backup.js'

const host = '127.0.0.1'
const day = 86400000
const start = Date.parse('2026-12-12T01:59:59+08:00')

function temporaryCertificate() {
  const paths = (process.env.PATH || '').split(delimiter).filter(Boolean)
  const windows = process.platform === 'win32'
  const programs = paths.map((dir) => join(dir, windows ? 'openssl.exe' : 'openssl'))
  if (windows)
    for (const dir of paths) {
      if (!existsSync(join(dir, 'git.exe'))) continue
      programs.push(join(dir, '../usr/bin/openssl.exe'), join(dir, '../../usr/bin/openssl.exe'))
    }
  const binary = process.env.OPENSSL || programs.find(existsSync)
  if (!binary) throw new Error('未找到 OpenSSL，请设置 OPENSSL 为可执行文件路径')
  // Write both PEM blocks to stdout. Do not log errors containing the child process buffers.
  const result = spawnSync(
    binary,
    [
      'req',
      '-x509',
      '-newkey',
      'ec',
      '-pkeyopt',
      'ec_paramgen_curve:prime256v1',
      '-nodes',
      '-days',
      '1',
      '-sha256',
      '-subj',
      '/CN=localhost',
      '-addext',
      'subjectAltName=IP:' + host,
      '-keyout',
      '-',
    ],
    { encoding: 'utf8', windowsHide: true, timeout: 15000 },
  )
  const key = result.stdout?.match(
    /-----BEGIN (?:EC )?PRIVATE KEY-----[^]*?-----END (?:EC )?PRIVATE KEY-----/,
  )?.[0]
  const cert = result.stdout?.match(/-----BEGIN CERTIFICATE-----[^]*?-----END CERTIFICATE-----/)?.[0]
  if (result.status !== 0 || !key || !cert)
    throw new Error('无法生成临时证书，请使用支持 req -addext 的 OpenSSL')
  assert.equal(new X509Certificate(cert).checkIP(host), host)
  return { key, cert }
}

async function listen(server) {
  server.listen(0, host)
  await once(server, 'listening')
  assert.equal(server.address().address, host)
}

async function close(server) {
  if (!server?.listening) return
  await new Promise((resolve) => {
    server.close(resolve)
    server.closeAllConnections()
  })
}

function legacyResident(database) {
  const token = randomBytes(32).toString('base64url')
  const owner = createHash('sha256').update(token).digest('hex')
  const db = new DatabaseSync(database)
  try {
    db.exec(`CREATE TABLE rooms(id INTEGER PRIMARY KEY,owner TEXT UNIQUE,profile TEXT NOT NULL,
      knocks INTEGER NOT NULL DEFAULT 0) STRICT`)
    const { id, demo, lit, knocks, ...profile } = seeds[0]
    db.prepare('INSERT INTO rooms VALUES(1,NULL,?,0)').run(JSON.stringify(profile))
    db.prepare('INSERT INTO rooms VALUES(?,?,?,?)').run(
      seeds.length + 1,
      owner,
      JSON.stringify({ ...profile, name: '归来的灯' }),
      3,
    )
  } finally {
    db.close()
  }
  return 'twoam=' + token
}

function summary(database, time) {
  const db = new DatabaseSync(database, { readOnly: true })
  try {
    return report(db, time)
  } finally {
    db.close()
  }
}

async function pilot() {
  const { key, cert } = temporaryCertificate()
  const pin = new X509Certificate(cert).fingerprint256
  // A resumed TLS session can omit the certificate. Require a full peer certificate for every check.
  const agent = new https.Agent({
    ca: cert,
    rejectUnauthorized: true,
    keepAlive: false,
    maxCachedSessions: 0,
  })
  const access = randomBytes(32).toString('hex')
  const base = mkdtempSync(privatePath(join(tmpdir(), 'two-am-pilot-')))
  const original = join(base, 'two-am.sqlite')
  const oldCookie = legacyResident(original)
  let backend,
    now = start,
    requests = 0,
    denials = 0
  // The proxy is only a test fixture. Restrict it to this run's local client and a fixed upstream.
  const proxy = https.createServer({ key, cert }, (req, res) => {
    if (req.socket.remoteAddress !== host || req.headers['x-pilot'] !== access || !backend?.listening) {
      res.writeHead(403).end()
      return
    }
    const headers = { ...req.headers, connection: 'close', 'x-real-ip': req.socket.remoteAddress }
    delete headers['x-pilot']
    const upstream = http.request(
      {
        host,
        port: backend.address().port,
        method: req.method,
        path: req.url,
        headers,
        agent: false,
      },
      (reply) => {
        res.writeHead(reply.statusCode, reply.headers)
        reply.pipe(res)
      },
    )
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502)
      res.end()
    })
    req.pipe(upstream)
  })
  try {
    await listen(proxy)
    const port = proxy.address().port
    const origin = 'https://' + host + ':' + port
    async function restart(database) {
      await close(backend)
      backend = createHouseServer({
        database,
        now: () => now,
        publicOrigin: origin,
        trustProxy: true,
      })
      await listen(backend)
    }

    function session(cookie = '') {
      return async function request(path, data, status = 200, source = origin) {
        const headers = { 'x-pilot': access, origin: source, 'content-type': 'application/json' }
        if (cookie) headers.cookie = cookie
        const req = https.request({
          host,
          port,
          path,
          method: data ? 'POST' : 'GET',
          agent,
          headers,
          signal: AbortSignal.timeout(15000),
        })
        const response = once(req, 'response')
        req.end(data ? JSON.stringify(data) : undefined)
        const [res] = await response
        assert.ok(
          res.socket.authorized && res.socket.getPeerCertificate().fingerprint256 === pin,
          '无法验证演练证书',
        )
        assert.equal(res.statusCode, status, path + ' 返回状态异常')
        requests++
        if (status >= 400) denials++
        const issued = res.headers['set-cookie']?.[0]
        if (path === '/healthz') assert.ok(!issued)
        if ((path === '/api/state' && !cookie) || (path === '/api/future' && data && status === 200))
          assert.ok(issued)
        if (issued) {
          assert.ok(['Secure', 'HttpOnly', 'SameSite=Strict'].every((flag) => issued.includes(flag)))
          if (path === '/api/future') assert.ok(issued.includes('Max-Age=' + 400 * 86400))
          const next = issued.split(';')[0]
          assert.ok(!cookie || cookie === next)
          cookie = next
        }
        const chunks = []
        for await (const part of res) chunks.push(part)
        const body = Buffer.concat(chunks).toString('utf8')
        if (path === '/') return body
        assert.equal(res.headers['cache-control'], 'no-store')
        const result = JSON.parse(body)
        if (status >= 400) assert.deepEqual(Object.keys(result), ['error'])
        return result
      }
    }
    await restart(original)
    const old = session(oldCookie),
      newcomer = session()
    assert.deepEqual(await newcomer('/healthz'), { ok: true })
    assert.match(await newcomer('/'), /夜猫公寓/)
    const first = await old('/api/state')
    assert.equal(first.me, seeds.length + 1)
    assert.deepEqual(first.rooms.map((room) => room.id), [first.me])
    assert.equal(first.rooms.find((r) => r.id === first.me).knocks, 3)
    assert.equal((await newcomer('/api/state')).me, null)
    for (const visitor of [old, newcomer]) await visitor('/api/event', { event: 'visit' })
    await old('/api/presence', { tabId: 'pilot', online: true })
    const profile = { ...seeds[1], name: '演练访客', expectedId: null }
    await newcomer('/api/room', profile, 403, 'https://other.invalid')
    assert.equal((await newcomer('/api/state')).me, null)
    const { id: me } = await newcomer('/api/room', profile)
    assert.equal(me, first.me + 1)
    await newcomer('/api/moods', { expectedId: me, mood: 'hope' })
    assert.deepEqual((await old('/api/moods')).groups.find((g) => g.key === 'hope').ids, [me])
    const text = '仅供隔离演练的未来信 ' + randomBytes(12).toString('hex')
    const payload = { expectedId: me, text, days: 7, clientId: 'pilot-once' }
    const letter = await newcomer('/api/future', payload)
    assert.equal(letter.opensAt, start + 7 * day)
    assert.deepEqual(await newcomer('/api/future', payload), letter)
    const open = { expectedId: me, id: letter.id }
    await old('/api/future/open', open, 409)
    await newcomer('/api/future/open', open, 403)
    const bottle = await newcomer('/api/bottles', { expectedId: me, text: '深夜试住演练' })
    assert.equal(bottle.delivered, true)
    assert.equal((await old('/api/bottles')).received[0].id, bottle.id)
    await old('/api/bottles/reply', { expectedId: first.me, id: bottle.id, text: '有回音了' })
    assert.equal((await newcomer('/api/portrait?expectedId=' + me)).answered, 1)
    const { night } = await newcomer('/api/porch')
    const lamp = { kind: 'lamp', night, expectedId: me }
    const guest = { ...lamp, expectedId: first.me }
    await newcomer('/api/porch/post', { ...lamp, text: '这一盏灯留在屋顶' })
    const { lamp: picked } = await old('/api/porch/pick', guest)
    assert.equal(picked.text, '这一盏灯留在屋顶')
    await old('/api/porch/thank', { ...guest, id: picked.id })
    await old('/api/porch/post', { ...guest, kind: 'radio', text: '午夜的一首歌' })
    const { radio } = await newcomer('/api/porch/pick', { ...lamp, kind: 'radio' })
    assert.equal(radio.text, '午夜的一首歌')
    await newcomer('/api/porch?expectedId=' + first.me, undefined, 409)
    now += 1000
    const scene = await newcomer('/api/snapshot')
    const { report: observed } = await old('/api/observation')
    assert.deepEqual(observed, { date: scene.date, online: 2, counts: null })
    assert.equal(scene.online, 2)
    assert.deepEqual(scene.rooms.map((room) => room.id), [first.me, me])
    assert.ok(!JSON.stringify(scene).includes(text))
    assert.ok(scene.rooms.every((room) => !('mood' in room)))
    assert.equal(summary(original, now).reply.pending, 1)
    await restart(original)
    assert.equal((await newcomer('/api/state')).me, me)
    assert.equal((await newcomer('/api/moods')).mine, null)
    assert.equal((await newcomer('/api/bottles')).sent[0].reply, '有回音了')
    assert.equal((await newcomer('/api/porch?expectedId=' + me)).radio.text, radio.text)
    const list = (await newcomer('/api/future?expectedId=' + me)).letters
    assert.equal(list.length, 1)
    assert.ok(!('text' in list[0]) && !list[0].ready)
    now = start + day
    await newcomer('/api/event', { event: 'visit' })
    const before = summary(original, now)
    const copy = await backupDatabase(original, join(base, 'backups'))
    assert.equal(copy.snapshots, 1)
    const file = readFileSync(copy.path)
    assert.ok(!file.includes(Buffer.from(text)))
    assert.ok(!file.includes(Buffer.from(oldCookie.split('=')[1])))
    await close(backend)
    const restored = await restoreBackup(copy.path, join(base, 'restored'))
    assert.deepEqual(verifyDatabase(copy.path), verifyDatabase(restored.path))
    assert.deepEqual(summary(restored.path, now), before)
    now = letter.opensAt - 1
    await restart(restored.path)
    const recovered = await newcomer('/api/porch?expectedId=' + me)
    assert.ok(recovered.echoes.some((e) => e.kind === 'lamp'))
    assert.equal(recovered.radio, null)
    assert.deepEqual((await newcomer('/api/observation?date=' + observed.date)).report, observed)
    await newcomer('/api/future/open', open, 403)
    now++
    assert.equal((await newcomer('/api/state')).due, 1)
    await old('/api/future/open', { ...open, expectedId: first.me }, 404)
    assert.ok((await newcomer('/api/future/open', open)).text === text)
    assert.equal((await newcomer('/api/state')).due, 0)
    await newcomer('/api/event', { event: 'visit' })
    const stats = summary(restored.path, start + 8 * day)
    assert.equal(stats.visitors.n, 2)
    assert.equal(stats.residents.n, 1)
    assert.equal(stats.conversion.d, 1)
    for (const key of ['d1', 'd7', 'interaction', 'reply']) {
      const m = stats[key]
      assert.deepEqual([m.n, m.d, m.status], [1, 1, 'small'])
    }
    assert.deepEqual([stats.share.n, stats.share.d, stats.share.status], [0, 1, 'small'])
    console.log('本机 HTTPS 演练通过 · 虚构身份与独立数据库')
    console.log('证书验证通过的请求', requests, '· 预期拒绝', denials, '· 旧住户 1 · 新入住 1')
    console.log('服务重启 1 次 · 在线备份 1 份 · 新目录还原 1 次 · 到期拆信 1 封')
    console.log('留灯接力、匿名投稿、跨夜回音与两点观察归档均已验证')
    console.log('次日和第七日回访均为 1/1 · 互动 1/1 · 回信 1/1 · 分享 0/1 · 样本不足')
  } finally {
    agent.destroy()
    await close(proxy)
    await close(backend)
  }
}

await pilot()
