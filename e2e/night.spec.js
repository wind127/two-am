import { test as base, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { loadImage } from '@napi-rs/canvas'
import { createHouseServer } from '../server.js'
import { seeds } from '../public/seeds.js'

// No data shared between tests or projects. Hold the server clock just before
// 02:00 and step across the boundary without changing the machine clock.
const test = base.extend({
  house: async ({}, use) => {
    let time = Date.parse('2026-12-10T01:59:59+08:00')
    const server = createHouseServer({ database: ':memory:', seeds, now: () => time })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    try {
      await use({ url: 'http://127.0.0.1:' + server.address().port, advance: (ms) => (time += ms) })
    } finally {
      server.close()
      server.closeAllConnections()
    }
  },
  start: async ({ page, house }, use) => {
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(house.url)
    await expect(page.locator('#rooms button')).toHaveCount(18)
    await page.evaluate(() => document.fonts.ready)
    await use(page)
    expect(errors).toEqual([])
  },
})
async function join(page, name = '夜行列车') {
  await page.locator('#home').click()
  await page.getByLabel('昵称').fill(name)
  await page.getByLabel('心情').fill('我在天台听雨。')
  await page.locator('[name=theme]').selectOption('4')
  await page.locator('[name=pet]').selectOption('3')
  await page.locator('[name=activity]').selectOption('2')
  await page.locator('#roomForm .gold').click()
  await expect(page.locator('#title')).toContainText(name)
  await expect(page.locator('#status')).toContainText('听歌')
}
test('两位陌生人 · 房间链接、敲窗、便签、熄灯、重亮', async ({ start: owner, browser, house }) => {
  await join(owner)
  const neighbor = await browser.newPage()
  try {
    await neighbor.goto(house.url + '/?room=19')
    await expect(neighbor.locator('#title')).toContainText('701 室')
    await expect(neighbor.locator('#message')).toHaveText('我在天台听雨。')
    await expect(neighbor.locator('#edit')).toHaveCount(0)
    await neighbor.locator('#knock').click()
    await expect(neighbor.locator('#knocks')).toContainText('1 次')
    await neighbor.locator('#write input').fill('今晚路过 <小城> & 明天见')
    await neighbor.locator('#write button').click()
    await expect(neighbor.locator('#notes')).toContainText('夜游客')
    await expect(owner.locator('#knocks')).toContainText('1 次')
    await expect(owner.locator('#notes')).toContainText('今晚路过 <小城> & 明天见')
    await owner.locator('#notes button').click()
    await owner.getByText('确认移除').click()
    await expect(neighbor.locator('#notes')).toContainText('空着')
    await owner.locator('#light').click()
    await expect(neighbor.locator('#status')).toContainText('已熄灯')
    await expect(neighbor.locator('#stats')).toContainText('0 位住户在线')
    await owner.locator('#light').click()
    await expect(neighbor.locator('#status')).toContainText('听歌')
  } finally {
    await neighbor.close()
  }
})
test('装修可回读 · 随机串门、复制入口和键盘返回', async ({ start: p }) => {
  await p.locator('#random').focus()
  await p.keyboard.press('Enter')
  await expect(p.locator('#status')).toContainText('示例房间')
  const previous = await p.locator('#title').textContent()
  await p.locator('#next').click()
  await expect(p.locator('#title')).not.toHaveText(previous)
  await p.keyboard.press('Escape')
  await expect(p.locator('#random')).toBeFocused()
  await join(p)
  await expect(p.locator('#share')).toHaveText('复制房间链接')
  await p.locator('#edit').click()
  await expect(p.locator('select[name=theme]')).toHaveValue('4')
  await expect(p.locator('select[name=pet]')).toHaveValue('3')
  await p.getByLabel('心情').fill('雨停了')
  await p.locator('select[name=layout]').selectOption('1')
  await p.locator('#roomForm .gold').click()
  await expect(p.locator('#message')).toHaveText('雨停了')
  await p.reload()
  await expect(p.locator('#rooms button')).toHaveCount(19)
  await p.locator('#home').click()
  await expect(p.locator('#message')).toHaveText('雨停了')
  await p.locator('#edit').click()
  await expect(p.locator('select[name=layout]')).toHaveValue('1')
})
test('320–1440 像素 · 不溢出，楼层门牌不遮窗，移动端月亮避开标题', async ({ start: p }) => {
  await join(p)
  await p.locator('#close').click()
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [700, 880],
    [768, 1024],
    [900, 700],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height })
    await p.evaluate(() => window.scrollTo(0, 0))
    await expect.poll(() => p.locator('#sky').evaluate((c) => c.width)).toBe(Math.ceil(width / 2))
    const report = await p.evaluate(() => {
      const box = (el) => el.getBoundingClientRect()
      const canvas = document.querySelector('#sky')
      const bounds = box(document.querySelector('h1'))
      const stats = box(document.querySelector('#stats span:last-child'))
      const w = canvas.width,
        h = canvas.height
      const px = canvas.getContext('2d').getImageData(0, 0, w, h).data
      let collision = 0
      for (let y = 0; y < h * 0.35; y++)
        for (let x = Math.floor(w * 0.74); x < w; x++) {
          const i = (y * w + x) * 4
          if (
            px[i] > 248 &&
            px[i + 1] > 206 &&
            px[i + 2] < 197 &&
            ((x * 2 < bounds.right && y * 2 > bounds.top && y * 2 < bounds.bottom) ||
              (x * 2 < stats.right && y * 2 > stats.top && y * 2 < stats.bottom))
          )
            collision++
        }
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        overlap: [...document.querySelectorAll('.floor')].some(
          (f) => box(f).right > box(document.querySelector('#rooms')).left
        ),
        dock: [...document.querySelectorAll('nav button')].every(
          (e) => box(e).x >= 0 && box(e).right <= innerWidth && box(e).height >= 44
        ),
        collision,
      }
    })
    expect(report, 'width=' + width).toEqual({ overflow: 0, overlap: false, dock: true, collision: 0 })
  }
})
test('当前合影、两点存档及明信片可解码', async ({ start: p, house }) => {
  await join(p)
  async function save(height) {
    const promise = p.waitForEvent('download')
    await p.locator('#download').click()
    const file = await promise
    const png = await readFile(await file.path())
    expect(png.subarray(1, 4).toString()).toBe('PNG')
    const image = await loadImage(png)
    expect(image.width).toEqual(1344)
    expect(image.height).toEqual(height)
    return png
  }
  await p.locator('#card').click()
  await save(1604)
  await p.locator('#close').click()
  await p.locator('#photo').click()
  await expect(p.locator('#date')).toBeDisabled()
  await save(2600)
  await p.locator('#close').click()
  house.advance(1500)
  await p.reload()
  await expect(p.locator('.mine')).toBeVisible()
  await p.locator('#photo').click()
  await expect(p.locator('#date')).toBeEnabled()
  await p.locator('#date').fill('2026-12-10')
  await expect(p.locator('#live')).toHaveAttribute('aria-pressed', 'false')
  await save(2600)
  await p.locator('#date').fill('2026-12-09')
  await expect(p.locator('.poster')).toContainText('没有全景')
  await expect(p.locator('#download')).toBeDisabled()
})
test('断网失败可见，草稿保留，重试后入住', async ({ start: p }) => {
  await p.locator('#home').click()
  await p.getByLabel('昵称').fill('晴天')
  await p.route('**/api/room', (r) => r.abort())
  await p.locator('#roomForm .gold').click()
  await expect(p.locator('dialog .feedback')).toContainText('连不上')
  await expect(p.getByLabel('昵称')).toHaveValue('晴天')
  await p.unroute('**/api/room')
  await p.locator('#roomForm .gold').click()
  await expect(p.locator('#title')).toContainText('晴天')
})
test('电台由用户开启，房间音乐和电台均能停止', async ({ start: p }) => {
  await p.locator('#radio').click()
  await expect(p.getByText('停止播放')).toHaveAttribute('aria-pressed', 'true')
  await p.getByText('月球漫步').click()
  await expect(p.locator('#radio')).toHaveClass(/on/)
  await p.getByText('停止播放').click()
  await expect(p.locator('#radio')).not.toHaveClass(/on/)
  await p.locator('#close').click()
  await p.locator('#room-16').click()
  await p.locator('#listen').click()
  await expect(p.locator('#listen')).toContainText('停止播放')
  await p.locator('#listen').click()
  await expect(p.locator('#radio')).not.toHaveClass(/on/)
})
test('多标签页编辑冲突 · 旧草稿保留但不覆盖新布置', async ({ start: p, house }) => {
  await join(p)
  await p.locator('#edit').click()
  await p.getByLabel('心情').fill('尚未完成的旧草稿')
  const tab = await p.context().newPage()
  try {
    await tab.goto(house.url)
    await expect(tab.locator('.mine')).toBeVisible()
    await tab.locator('#home').click()
    await tab.locator('#edit').click()
    await tab.getByLabel('心情').fill('这是更新的版本')
    await tab.locator('#roomForm .gold').click()
    await expect(tab.locator('#message')).toHaveText('这是更新的版本')
    await p.bringToFront()
    await p.locator('#roomForm .gold').click()
    await expect(p.locator('dialog .feedback')).toContainText('房间已经变化')
    await expect(p.getByLabel('心情')).toHaveValue('尚未完成的旧草稿')
    await p.reload()
    await expect(p.locator('.mine')).toBeVisible()
    await p.locator('#home').click()
    await expect(p.locator('#message')).toHaveText('这是更新的版本')
  } finally {
    await tab.close()
  }
})
test('拒绝剪贴板权限时可手动复制准确的直达链接', async ({ start: p, house }) => {
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await p.locator('#room-16').click()
  await p.locator('#share').click()
  await expect(p.locator('#fallback')).toHaveValue(house.url + '/?room=16')
})
test('首页、编辑、详情和相册的 WCAG 严重问题为零', async ({ start: p }) => {
  for (const trigger of [null, '#home', '#room-16', '#photo']) {
    if (trigger) await p.locator(trigger).click()
    if (trigger === '#photo') await expect(p.locator('.poster canvas')).toBeVisible()
    const result = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    const serious = result.violations.filter((x) => ['critical', 'serious'].includes(x.impact))
    expect(
      serious.map((x) => [x.id, x.nodes.map((n) => n.target)]),
      trigger || 'home'
    ).toEqual([])
    if (trigger) await p.locator('#close').click()
  }
})
