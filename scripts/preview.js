// Recreate the README illustrations against an empty, disposable apartment.
// No network services, local profiles or resident data are used.
import { once } from 'node:events'
import { chromium } from '@playwright/test'
import { createHouseServer } from '../server.js'
import { seeds } from './seeds.js'

const time = Date.parse('2026-12-12T02:00:00+08:00')
let now = time
const server = createHouseServer({ database: ':memory:', seeds, now: () => now })
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const url = 'http://127.0.0.1:' + server.address().port
let browser
try {
  browser = await chromium.launch()
  const page = await browser.newPage({
    locale: 'zh-CN',
    viewport: { width: 1440, height: 900 },
    timezoneId: 'Asia/Shanghai',
    reducedMotion: 'reduce',
  })
  await page.clock.setFixedTime(time)
  await page.goto(url)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForFunction(() => {
    const ctx = document.querySelector('#room-16 canvas')?.getContext('2d')
    return ctx?.getImageData(5, 5, 1, 1).data[3] === 255
  })
  await page.screenshot({ path: 'docs/apartment.png' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => document.querySelector('#sky').width === 195)
  await page.screenshot({ path: 'docs/mobile.png' })
  await page.locator('#room-17').click()
  await page.locator('#card').click()
  const dl = page.waitForEvent('download')
  await page.locator('#download').click()
  await (await dl).saveAs('docs/postcard.png')
  await page.locator('#close').click()
  await page.locator('#home').click()
  await page.getByLabel('昵称').fill('山茶')
  await page.getByLabel('心情').fill('等第一班电车。')
  await page.locator('[name=theme]').selectOption('4')
  await page.locator('[name=activity]').selectOption('3')
  await page.locator('[name=avatar]').selectOption('3')
  await page.screenshot({ path: 'docs/decorate.png' })
  await page.locator('#roomForm .gold').click()
  await page.locator('#growth').waitFor()
  await page.locator('#close').click()
  await page.locator('#sea').click()
  await page.locator('textarea').fill('晚风把窗帘吹了起来。\n刚才有一颗流星，分给你一半。')
  await page.screenshot({ path: 'docs/bottle.png' })
  await page.locator('.letter-form button').click()
  await page.locator('.letter').waitFor()
  await page.locator('#close').click()
  for (let i = 0; i < 2; i++) {
    now += 86400000
    await page.reload()
    await page.locator('.mine').waitFor()
  }
  await page.locator('#home').click()
  await page.locator('#growth').click()
  await page.screenshot({ path: 'docs/gifts.png' })
  await page.locator('#close').click()
  await page.locator('#weather').click()
  await page.locator('[data-sky="meteor"]').click()
  await page.screenshot({ path: 'docs/forecast.png' })
  await page.locator('#close').click()
  // Seed only this transient server, after the unbiased lobby screenshots.
  const moods = ['miss', 'work', 'linger', 'quiet', 'hope', 'rest']
  for (let n = 0; n < 16; n++) {
    const room = {
      name: '楼上邻居' + n,
      message: '',
      theme: n % 5,
      layout: 1,
      activity: n % 4,
      pet: 1,
      avatar: 0,
      music: 0,
      decor: 1,
    }
    const created = await fetch(url + '/api/room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(room),
    })
    const { id } = await created.json()
    const headers = {
      'Content-Type': 'application/json',
      Cookie: created.headers.get('set-cookie').split(';')[0],
    }
    const post = async (path, data) => {
      const r = await fetch(url + '/api/' + path, { method: 'POST', headers, body: JSON.stringify(data) })
      if (!r.ok) throw new Error('demo ' + path + ' ' + r.status)
      return r.json()
    }
    await post('moods', { expectedId: id, mood: moods[n % 6] })
    if (n === 0) {
      const { night } = await (await fetch(url + '/api/porch')).json()
      await post('porch/post', {
        kind: 'lamp',
        expectedId: id,
        night,
        text: '今天走过河边，看到一盏像橘子一样的路灯。把它留给你。',
      })
      await post('porch/post', {
        kind: 'radio',
        expectedId: id,
        night,
        text: '洗好的床单，和一觉睡到自然醒的星期天。',
      })
      const bottle = await post('bottles/pick', {})
      await post('bottles/star', { id: bottle.id })
      await post('bottles/reply', { id: bottle.id, text: '那我把愿望也分给你。' })
    }
  }
  await page.reload()
  await page.locator('.mine').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.locator('#moods').click()
  await page.locator('[data-mood=hope]').click()
  await page.screenshot({ path: 'docs/moods.png' })
  await page.locator('#close').click()
  await page.locator('#porch').click()
  for (const section of ['lamp', 'radio']) {
    await page.locator('[data-page=' + section + ']').click()
    await page.locator('#porch-pick').click()
    await page.locator('#porch-thank').waitFor()
    await page.screenshot({ path: 'docs/' + section + '.png' })
  }
  await page.locator('#close').click()
  await page.locator('#portrait').click()
  await page.locator('#save-report:enabled').waitFor()
  await page.screenshot({ path: 'docs/report.png' })
  const card = page.waitForEvent('download')
  await page.locator('#save-report').click()
  await (await card).saveAs('docs/night-card.png')
  await page.locator('#close').click()
  await page.locator('#future').click()
  await page.locator('#write-future').click()
  await page.locator('#future-form textarea').fill('记得把那颗流星的愿望写下来。')
  await page.locator('#seal').click()
  await page.locator('.future-item').waitFor()
  now += 7 * 86400000
  await page.reload()
  await page.locator('#due').waitFor()
  await page.locator('#future').click()
  await page.locator('.future-item button').waitFor()
  await page.screenshot({ path: 'docs/future.png' })
  await page.locator('#close').click()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForFunction(() => document.querySelector('#sky').width === 720)
  await page.screenshot({ path: '.tmp/test-view.png' })
} finally {
  await browser?.close()
  server.close()
}
