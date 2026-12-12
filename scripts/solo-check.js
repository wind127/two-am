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
    const data = await readFile(resolve('.tmp/solo-v3/dist', path.slice(1)))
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
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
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
    await p.screenshot({ path: '.tmp/solo-' + name + '.png' })
  }
  await el('#room-20').waitFor()
  await snap('home')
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
  await p.setViewportSize({ width: 320, height: 640 })
  await p.reload()
  await el('#room-19').waitFor()
  assert.equal(await el('#room-21').count(), 0)
  assert.deepEqual(await p.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]), [
    0,
    0,
    '',
  ])
  await snap('small')
  assert.deepEqual(errors, [])
  console.log('Solo browser walkthrough OK, no API calls, no external resources, no persistent page state')
} finally {
  await browser?.close()
  server.close()
  server.closeAllConnections()
}
