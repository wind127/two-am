import { chromium } from '@playwright/test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { resolve, extname } from 'node:path'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.css': 'text/css; charset=utf-8',
  '.wav': 'audio/wav',
}
const server = createServer(async (req, res) => {
  const path = req.url === '/' ? '/index.html' : req.url
  try {
    if (!/^\/(?:radio\/)?[a-z0-9-]+\.[a-z0-9]+$/.test(path)) throw new Error()
    const data = await readFile(resolve('.tmp/solo-v4/dist', path.slice(1)))
    res.writeHead(200, { 'Content-Type': types[extname(path)] })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const url = 'http://127.0.0.1:' + server.address().port
let browser
mkdirSync('.tmp', { recursive: true })
try {
  browser = await chromium.launch()
  const p = await browser.newPage({ locale: 'zh-CN', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', (route) => {
    const req = route.request()
    if (!req.url().startsWith(url + '/') || req.method() !== 'GET' || req.url().includes('/api/')) {
      errors.push('unexpected network request')
      return route.abort()
    }
    return route.continue()
  })
  p.setDefaultTimeout(16000)
  await p.goto(url)
  const el = (s) => p.locator(s)
  const press = async (s) => el(s).click()
  const snap = async (name) => {
    await p.evaluate(() => document.fonts.ready)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    await p.screenshot({ path: '.tmp/solo-v4/' + name + '.png' })
  }
  await el('#room-20').waitFor()
  await snap('home')
  await press('#porch')
  await el('#porch-move').waitFor()
  assert.match(await el('#porch-view').innerText(), /单人试住/)
  await press('#close')
  await press('#future')
  await press('#diary-enroll')
  await p.getByLabel('昵称').fill('试住者')
  await press('#roomForm .gold')
  await press('#write-future')
  await el('#future-form textarea').fill('七天后读到这里。')
  await press('#seal')
  await el('.future-item').waitFor()
  await press('#close')
  await press('#skip-week')
  await el('#due').waitFor()
  await press('#future')
  await snap('future')
  await press('.future-item button')
  assert.equal(await el('#paper').textContent(), '七天后读到这里。')
  await press('#close')
  await press('#moods')
  await press('[data-mood=hope]')
  await snap('map')
  await press('#meet')
  await el('#status').waitFor()
  assert.equal(await el('#share').isVisible(), false)
  await press('#close')
  await press('#portrait')
  await el('#save-report').waitFor()
  await snap('card')
  await press('#close')
  await press('#sea')
  await press('[data-section=write]')
  await el('textarea').fill('试住瓶')
  await press('.letter-form button')
  await el('.answer').waitFor()
  await press('#close')
  await press('#porch')
  await press('[data-page=lamp]')
  await press('#porch-pick')
  assert.match(await el('.dispatch blockquote').innerText(), /示例留灯/)
  await press('#porch-thank')
  assert.match(await el('.thanked').innerText(), /模拟/)
  await el('#porch-post textarea').fill('这里给你留了灯')
  await press('#porch-post button')
  assert.equal(await el('.my-line p').innerText(), '这里给你留了灯')
  await snap('lamp')
  await press('[data-page=radio]')
  await press('#porch-pick')
  const first = await el('.dispatch blockquote').innerText()
  assert.match(first, /示例投稿/)
  await press('#porch-pick')
  assert.notEqual(await el('.dispatch blockquote').innerText(), first)
  await press('#porch-thank')
  await el('#porch-post textarea').fill('今晚适合散步')
  await press('#porch-post button')
  await el('.my-line p').waitFor()
  await snap('radio')
  await press('[data-page=echo]')
  await el('#read-echoes').waitFor()
  const echoes = await el('.echo-line span').allTextContents()
  assert.ok(echoes.length >= 4 && echoes.every((line) => line.includes('示例')))
  assert.ok(echoes.some((line) => line.includes('电台')))
  assert.ok(echoes.some((line) => line.includes('灯')))
  await snap('echo')
  await press('#read-echoes')
  await el('#read-echoes').waitFor({ state: 'detached' })
  await press('[data-page=report]')
  await el('#observation').waitFor()
  assert.equal(await el('#copy-observation').count(), 0)
  assert.match(await el('#observation').getAttribute('alt'), /模拟数据/)
  assert.deepEqual(await el('#observation').evaluate(async (img) => {
    await img.decode()
    return [img.naturalWidth, img.naturalHeight]
  }), [1080, 1440])
  await snap('observation')
  await press('#close')
  await press('#skip-one')
  await el('#echo-count').waitFor({ state: 'hidden' })
  await press('#porch')
  await el('#porch-post textarea').waitFor()
  assert.equal(await el('#porch-post textarea').inputValue(), '')
  await press('#close')
  // Switching in place keeps the time machine and the visitor's own text.
  await el('#language').selectOption('en')
  await el('#room-19 .who').filter({ hasText: 'Isle' }).waitFor()
  assert.equal(await el('#solo-day').innerText(), 'Day 9')
  assert.equal(await el('#home-label').innerText(), 'My Room')
  await press('#home')
  await el('#notes li').filter({ hasText: 'Sample note' }).waitFor()
  assert.match(await el('#title').innerText(), /试住者/)
  await press('#close')
  await press('#sea')
  await press('[data-section=sent]')
  await el('.answer').waitFor()
  assert.match(await el('.answer').innerText(), /Sample reply/)
  assert.match(await el('.words').first().innerText(), /试住瓶/)
  await press('#close')
  await press('#porch')
  await press('[data-page=radio]')
  await press('#porch-pick')
  assert.match(await el('.dispatch blockquote').innerText(), /Sample broadcast/)
  await press('#close')
  await snap('english')
  await p.reload()
  await el('#room-19').waitFor()
  assert.equal(await el('#language').inputValue(), 'en')
  assert.equal(await el('#solo-day').innerText(), 'Day 1')
  assert.equal(await el('#room-21').count(), 0)
  await el('#language').selectOption('auto')
  await el('#room-19 .who').filter({ hasText: '示例' }).waitFor()
  await p.setViewportSize({ width: 320, height: 640 })
  await p.reload()
  await el('#room-19').waitFor()
  assert.equal(await el('#room-21').count(), 0)
  await press('#porch')
  await press('[data-page=report]')
  await el('#observation').waitFor()
  await snap('small-observation')
  await press('#close')
  assert.deepEqual(await p.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]), [
    0,
    0,
    '',
  ])
  await snap('small')
  assert.deepEqual(errors, [])
  console.log('Solo v4 browser walkthrough OK: memories, lamp, radio, echoes and demo poster, no API calls, no external resources, no persistent page state')
} finally {
  await browser?.close()
  server.close()
  server.closeAllConnections()
}
