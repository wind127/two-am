import assert from 'node:assert/strict'
import { test } from 'node:test'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { openHouse } from '../lib/house.js'
import { createDesk } from '../scripts/ops.js'

async function setup(t) {
  const file = 'file:' + randomUUID() + '?mode=memory&cache=shared'
  let clock = Date.now()
  const house = openHouse(file, [])
  const db = new DatabaseSync(file)
  const { server, key } = createDesk(db, () => clock)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    server.closeAllConnections()
    db.close()
    house.close()
  })
  const base = 'http://127.0.0.1:' + server.address().port
  const auth = { Authorization: 'Bearer ' + key }
  const call = (data, origin = base) =>
    fetch(base + '/review', {
      method: 'POST',
      headers: { ...auth, origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  const profile = {
    name: '住户',
    message: '窗外夜风',
    theme: 0,
    layout: 0,
    activity: 1,
    pet: 0,
    avatar: 1,
    music: 1,
    decor: 0,
  }
  const send = (user, path, body) =>
    house.handle({
      user,
      path: '/api/' + path,
      method: body ? 'POST' : 'GET',
      query: new URLSearchParams(),
      body,
      ip: 'localhost',
      time: clock,
    })
  const change = (message) => send('owner', 'room', { ...profile, message })
  const { id } = change('<script>1</script>')
  send('reporter', 'room', profile)
  send('reporter', 'report', { id, kind: 'room', reason: '垃圾广告' })
  return { base, auth, call, change, send, advance: (ms) => (clock += ms) }
}

test('值班链接本机限定，有效期、来源、正文上限和私密汇总', async (t) => {
  const { base, auth, call, advance } = await setup(t)
  const url = base + '/dashboard'
  const page = await (await fetch(base)).text()
  assert.ok(!page.includes(auth.Authorization.slice(7)))
  assert.equal((await fetch(url)).status, 401)
  assert.equal((await fetch(url, { headers: { ...auth, Origin: 'https://test.invalid' } })).status, 403)
  assert.equal((await call({ action: 'list' }, 'https://test.invalid')).status, 403)
  assert.equal((await call({ action: 'list', data: 'a'.repeat(1025) })).status, 413)
  const dash = await fetch(url, { headers: auth })
  assert.equal(dash.headers.get('cache-control'), 'no-store')
  const { night, calendar, pending } = await dash.json()
  assert.match(night, /次夜/)
  assert.match(calendar, /次日/)
  assert.equal(pending, 1)
  assert.doesNotMatch(night + calendar, /<script>1|垃圾广告|reporter/)
  advance(8 * 3600_000)
  assert.equal((await fetch(url, { headers: auth })).status, 401)
})

test('内容编辑后旧审核失效，重新确认才隐藏，恢复与忽略可见且无身份信息', async (t) => {
  const { call, change, send } = await setup(t)
  const request = async (data) => {
    const r = await call(data)
    assert.equal(r.status, 200)
    return r.json()
  }
  const list = await request({ action: 'list' })
  assert.doesNotMatch(JSON.stringify(list), /script|reporter|owner/)
  const id = list.reports[0].id
  const show = () => request({ action: 'show', id })
  const first = await show()
  assert.equal(first.currentContent.message, '<script>1</script>')
  change('文字已经变化')
  assert.equal((await call({ action: 'hide', id, revision: first.revision })).status, 409)
  const { revision } = await show()
  assert.equal((await request({ action: 'hide', id, revision })).ok, true)
  assert.equal(send('reporter', 'state').rooms.length, 1)
  assert.equal((await call({ action: 'dismiss', id, revision })).status, 409)
  assert.equal((await request({ action: 'restore', id, revision: (await show()).revision })).ok, true)
  assert.equal(send('reporter', 'state').rooms.length, 2)
  send('reporter', 'report', { id: 1, kind: 'room', reason: '其他' })
  const next = await request({ action: 'show', id: 2 })
  await request({ action: 'dismiss', id: 2, revision: next.revision })
  assert.equal((await request({ action: 'list' })).reports.length, 0)
})
