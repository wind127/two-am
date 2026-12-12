// Recreate the README illustrations against an empty, disposable apartment.
// No network services, local profiles or resident data are used.
import { once } from 'node:events'
import { chromium } from '@playwright/test'
import { createHouseServer } from '../server.js'
import { seeds } from '../public/seeds.js'

const time = Date.parse('2026-12-12T02:00:00+08:00')
const server = createHouseServer({ database: ':memory:', seeds, now: () => time })
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const url = 'http://127.0.0.1:' + server.address().port
let browser
try {
  browser = await chromium.launch()
  const page = await browser.newPage({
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
} finally {
  await browser?.close()
  server.close()
}
