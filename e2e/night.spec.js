import { test as base, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { loadImage } from '@napi-rs/canvas'
import { createHouseServer } from '../server.js'
import { seeds } from '../scripts/seeds.js'

// No data shared between tests or projects. Hold the server clock just before
// 02:00 and step across the boundary without changing the machine clock.
const test = base.extend({
  house: async ({}, use) => {
    let time = Date.parse('2026-12-10T01:59:59+08:00')
    const server = createHouseServer({ database: ':memory:', now: () => time })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    try {
      const url = 'http://127.0.0.1:' + server.address().port
      // Each request gets an independent owner. Exercise the production
      // listing rules even in tests that need several occupied floors.
      async function populate() {
        for (const profile of seeds) {
          const response = await fetch(url + '/api/room', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Origin: url },
            body: JSON.stringify(profile),
          })
          expect(response.status).toBe(200)
          expect((await response.json()).id).toBe(profile.id)
        }
      }
      await use({ url, populate, advance: (ms) => (time += ms) })
    } finally {
      server.close()
      server.closeAllConnections()
    }
  },
  start: async ({ page, house }, use) => {
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(house.url)
    await expect(page.locator('#stats')).toHaveText('等你第一个入住')
    await expect(page.locator('#rooms button')).toHaveCount(0)
    await page.evaluate(() => document.fonts.ready)
    await use(page)
    expect(errors).toEqual([])
  },
  occupied: async ({ start, house }, use) => {
    await house.populate()
    await start.reload()
    await expect(start.locator('#rooms button')).toHaveCount(seeds.length)
    await expect(start.locator('#stats')).toContainText(seeds.length + ' 位住户在线')
    await start.evaluate(() => document.fonts.ready)
    await use(start)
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
test('空楼不显示示例房，首位住户保留一楼门牌和单层合影', async ({ start: p }) => {
  await p.locator('#about').click()
  await expect(p.locator('#content')).not.toContainText(/示例房|楼下六层/)
  await p.locator('#close').click()
  await p.locator('#random').click()
  await expect(p.locator('body > .feedback')).toHaveText('暂时没有其他亮着的窗')
  await p.locator('#photo').click()
  await expect(p.locator('.poster')).toHaveText('还没有可合影的房间')
  await expect(p.locator('#download')).toBeDisabled()
  await p.locator('#close').click()
  await join(p)
  await expect(p.locator('#title')).toContainText('101 室')
  await p.locator('#close').click()
  await p.locator('#photo').click()
  await expect(p.locator('.poster canvas')).toHaveAttribute('height', '824')
})
test('两位陌生人 · 房间链接、敲窗、便签、熄灯、重亮', async ({ start: owner, browser, house }) => {
  await owner.evaluate(() => localStorage.setItem('twoam-inbox', 'Infinity'))
  await owner.reload()
  await expect(owner.locator('#stats')).toHaveText('等你第一个入住')
  await join(owner)
  const neighbor = await browser.newPage({ locale: 'zh-CN' })
  try {
    await neighbor.goto(house.url + '/?room=1')
    await expect(neighbor.locator('#title')).toContainText('101 室')
    await expect(neighbor.locator('#message')).toHaveText('我在天台听雨。')
    await expect(neighbor.locator('#edit')).toHaveCount(0)
    await neighbor.locator('#knock').click()
    await expect(neighbor.locator('#title')).toHaveText('先给自己留一扇窗吧')
    await neighbor.getByRole('button', { name: '再逛逛' }).click()
    await expect(neighbor.locator('#knocks')).toContainText('0 次')
    await neighbor.locator('#write input').fill('今晚路过 <小城> & 明天见')
    await neighbor.locator('#write button').click()
    await neighbor.getByRole('button', { name: '点亮我的房间' }).click()
    await neighbor.getByLabel('昵称').fill('向晚')
    await neighbor.locator('#roomForm .gold').click()
    await expect(neighbor.locator('#title')).toContainText('101 室')
    await expect(neighbor.locator('#write input')).toHaveValue('今晚路过 <小城> & 明天见')
    await expect(neighbor.locator('#notes')).toContainText('空着')
    await expect(neighbor.locator('#knocks')).toContainText('0 次')
    await neighbor.locator('#knock').click()
    await expect(neighbor.locator('#knocks')).toContainText('1 次')
    await neighbor.locator('#write button').click()
    await expect(neighbor.locator('#notes')).toContainText('向晚')
    await expect(owner.locator('#knocks')).toContainText('1 次')
    await expect(owner.locator('#notes')).toContainText('今晚路过 <小城> & 明天见')
    const readThrough = await owner.evaluate(() => Number(localStorage.getItem('twoam-inbox')))
    expect(Number.isSafeInteger(readThrough) && readThrough > 0).toBe(true)
    await owner.locator('#notes').getByRole('button', { name: '移除', exact: true }).click()
    await owner.getByText('确认移除').click()
    await expect(neighbor.locator('#notes')).toContainText('空着')
    await owner.locator('#light').click()
    await expect(neighbor.locator('#status')).toContainText('已熄灯')
    await expect(neighbor.locator('#stats')).toContainText('1 位住户在线')
    await owner.locator('#light').click()
    await expect(neighbor.locator('#status')).toContainText('听歌')
  } finally {
    await neighbor.close()
  }
})
test('游客草稿只留在对应房间，另一标签页入住也不会代发', async ({ occupied: p, house }) => {
  await p.locator('#room-1').click()
  await p.locator('#write input').fill('第一扇窗')
  await p.locator('#knock').click()
  await p.keyboard.press('Escape')
  await expect(p.locator('#write input')).toHaveValue('第一扇窗')
  await p.locator('#close').click()
  await p.locator('#room-2').click()
  await expect(p.locator('#write input')).toHaveValue('')
  await p.locator('#write button').click()
  await expect(p.locator('#join-room')).toBeVisible()
  await p.locator('#close').click()
  await expect(p.locator('#write input')).toHaveValue('')
  await p.locator('#close').click()
  await p.locator('#room-1').click()
  await p.locator('#write button').click()
  const other = await p.context().newPage()
  await other.goto(house.url)
  await expect(other.locator('#room-1')).toBeVisible()
  await join(other)
  await other.close()
  await expect(p.locator('#write input')).toHaveValue('第一扇窗')
  await expect(p.locator('#notes')).not.toContainText('第一扇窗')
  await expect(p.locator('#home-label')).toHaveText('我的房间')
})
test('装修可回读 · 随机串门、复制入口和键盘返回', async ({ occupied: p }) => {
  await p.locator('#random').focus()
  await p.keyboard.press('Enter')
  await expect(p.locator('#status')).toHaveText(/^正在/)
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
test('320–1440 像素 · 不溢出，楼层门牌不遮窗，移动端月亮避开标题', async ({ occupied: p }) => {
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
test('当前合影、两点存档及明信片可解码', async ({ occupied: p, house }) => {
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
test('电台由用户开启，房间音乐和电台均能停止', async ({ occupied: p }) => {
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
test('拒绝剪贴板权限时可手动复制准确的直达链接', async ({ occupied: p, house }) => {
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await p.locator('#room-16').click()
  await p.locator('#share').click()
  await expect(p.locator('#fallback')).toHaveValue(house.url + '/?room=16&from=room')
})
test('首页、编辑、详情和相册的 WCAG 严重问题为零', async ({ occupied: p }) => {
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

test('漂流瓶 · 无人时投瓶，捞起回信、自动收星、举报屏蔽和解除', async ({
  start: sender,
  browser,
  house,
}) => {
  const receiver = await browser.newPage({ locale: 'zh-CN', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  try {
    await join(sender)
    await sender.locator('#close').click()
    await sender.locator('#sea').click()
    const message = '从末班车上看见一颗星星。'
    await sender.locator('.letter-form textarea').fill(message)
    await sender.locator('.letter-form button').click()
    await expect(sender.locator('.letter')).toContainText('漂流中')
    await receiver.goto(house.url)
    await expect(receiver.locator('#rooms button')).toHaveCount(1)
    await join(receiver, '云上来客')
    await receiver.locator('#close').click()
    await receiver.locator('#sea').click()
    await receiver.locator('[data-section=received]').click()
    await receiver.locator('.pickup').click()
    await expect(receiver.locator('.letter .words')).toHaveText(message)
    await expect(receiver.locator('#mailbody')).not.toContainText('夜行列车')
    await receiver.locator('.star').click()
    await expect(receiver.locator('.letter')).toContainText('已送星')
    await receiver.locator('.reply').click()
    await receiver.locator('.letter-form textarea').fill('我也看见了，晚安。')
    await receiver.locator('.letter-form button').click()
    await expect(receiver.locator('.answer')).toContainText('我也看见了')
    await expect(sender.locator('.answer')).toContainText('我也看见了')
    await expect(sender.locator('.letter')).toContainText('收到星星')
    await expect(sender.locator('#mailbody')).not.toContainText('云上来客')
    await receiver.locator('.conduct').click()
    await receiver.locator('#report-form [type=submit]').click()
    await expect(receiver.locator('#report-form')).toContainText('等待管理员查看')
    await receiver.locator('#block').click()
    await expect(receiver.locator('#room-1')).toHaveCount(0)
    await expect(sender.locator('.letter')).toHaveCount(0)
    await receiver.locator('#about').click()
    await receiver.locator('#blocks').click()
    await receiver.getByRole('button', { name: '解除屏蔽' }).click()
    await expect(receiver.locator('#room-1')).toHaveCount(1)
    await expect(sender.locator('.answer')).toContainText('晚安')
  } finally {
    await receiver.close()
  }
})

test('信箱 · 断网重收、草稿与表情计数、身份消失后清除旧内容', async ({ start: p }) => {
  await join(p)
  await p.locator('#close').click()
  await p.route('**/api/bottles*', (route) => route.abort(), { times: 1 })
  await p.locator('#sea').click()
  await p.getByRole('button', { name: '重新收信' }).click()
  const content = '🌃'.repeat(120)
  await p.locator('textarea').fill(content)
  await expect(p.locator('.remaining')).toHaveText('120 / 120')
  await p.locator('[data-section=sent]').click()
  await p.locator('[data-section=write]').click()
  await expect(p.locator('textarea')).toHaveValue(content)
  await p.route('**/api/bottles', (route) => route.abort(), { times: 1 })
  await p.locator('.letter-form button').click()
  await expect(p.locator('dialog .feedback')).toContainText('连不上')
  await expect(p.locator('textarea')).toHaveValue(content)
  await p.locator('.letter-form button').click()
  await expect(p.locator('.words')).toHaveText(content)
  await p.context().clearCookies()
  await expect(p.locator('#home-label')).toHaveText('点亮房间')
  await expect(p.locator('dialog')).not.toBeVisible()
  await expect(p.locator('#content')).toBeEmpty()
})

test('跨日回访 · 私人天气、重复刷新不加天数、跳日领取和摆放月兔灯', async ({ start: p, house }) => {
  await p.locator('#weather').click()
  await p.locator('[data-sky=snow]').click()
  await expect(p.locator('[data-sky=snow]')).toHaveAttribute('aria-pressed', 'true')
  const weather = await p.locator('#weather-name').textContent()
  await p.locator('#close').click()
  await join(p)
  await expect(p.locator('#growth-status')).toContainText('第 1 天')
  await p.reload()
  await expect(p.locator('#home-label')).toHaveText('我的房间')
  await expect(p.locator('#weather-name')).toHaveText(weather)
  await p.locator('#home').click()
  await p.locator('#growth').click()
  await expect(p.locator('.reward button')).toHaveCount(0)
  house.advance(2 * 86400000)
  await p.reload()
  await expect(p.locator('#home-label')).toHaveText('我的房间')
  await p.locator('#home').click()
  await expect(p.locator('#growth-status')).toContainText('第 2 天')
  await p.locator('#growth').click()
  await expect(p.locator('.reward button')).toHaveCount(1)
  await p.getByRole('button', { name: '摆放月兔灯' }).click()
  await expect(p.locator('select[name=decor]')).toHaveValue('4')
  await p.locator('#roomForm .gold').click()
  await p.locator('#growth').click()
  await expect(p.locator('.reward').first()).toContainText('已摆放')
})

test('窄屏 · 天气、漂流瓶和窗台收藏无横向溢出及 WCAG 严重问题', async ({ start: p }) => {
  await p.setViewportSize({ width: 320, height: 640 })
  await join(p)
  for (const [button, ready] of [
    ['#growth', '#collection'],
    ['#weather', '#forecast'],
    ['#sea', 'textarea'],
  ]) {
    await p.locator(button).click()
    await expect(p.locator(ready)).toBeVisible()
    expect(await p.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), ready).toBe(
      true
    )
    const { violations } = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(
      violations
        .filter((v) => ['critical', 'serious'].includes(v.impact))
        .map((v) => [v.id, v.nodes.map((n) => n.target)]),
      ready
    ).toEqual([])
    await p.keyboard.press('Escape')
    await expect(p.locator('dialog')).not.toBeVisible()
  }
})

test('情绪地图 · 预览不发布，按亮灯和选择实时更新，访客可串门', async ({ start: p, house, browser }) => {
  await join(p)
  await p.locator('#close').click()
  await p.locator('#moods').click()
  await p.locator('[data-mood=hope]').click()
  await expect(p.locator('#my-choice')).toBeHidden()
  const visitor = await browser.newPage({ locale: 'zh-CN', reducedMotion: 'reduce' })
  try {
    await visitor.goto(house.url)
    await expect(visitor.locator('#room-1')).toBeVisible()
    await visitor.locator('#moods').click()
    await visitor.locator('[data-mood=hope]').click()
    await expect(visitor.locator('#meet')).toBeHidden()
    await p.locator('#choose-mood').click()
    await expect(p.locator('#my-choice')).toContainText('期待明天')
    await expect(visitor.locator('[data-mood=hope] b')).toHaveText('1')
    await visitor.locator('#meet').click()
    await expect(visitor.locator('#title')).toContainText('夜行列车')
    await p.locator('#cancel-mood').click()
    await expect(p.locator('[data-mood=hope] b')).toHaveText('0')
    await visitor.locator('#close').click()
    await visitor.locator('#moods').click()
    await expect(visitor.locator('[data-mood=hope] b')).toHaveText('0')
  } finally {
    await visitor.close()
  }
})

test('夜猫报告 · 游客入住后回到卡片，PNG 可解码，取消分享不虚报', async ({ start: p }) => {
  const shares = []
  p.on('request', (req) => {
    if (req.url().endsWith('/api/event') && req.postDataJSON()?.event === 'share') shares.push(req.url())
  })
  await p.evaluate(() => {
    Object.defineProperty(navigator, 'canShare', { value: () => true })
    Object.defineProperty(navigator, 'share', {
      value: async () => {
        throw new DOMException('Cancel', 'AbortError')
      },
    })
  })
  await p.locator('#portrait').click()
  await p.locator('#diary-enroll').click()
  await p.getByLabel('昵称').fill('屏幕外的人')
  await p.getByLabel('心情').fill('一段私人文字')
  await p.locator('#roomForm .gold').click()
  await expect(p.locator('#print canvas')).toHaveAttribute('aria-label', /到访 1 天，投瓶 0 封/)
  await expect(p.locator('#content')).not.toContainText('屏幕外的人')
  await p.locator('#share-report').click()
  await expect(p.locator('#share-report')).toBeEnabled()
  expect(shares).toHaveLength(0)
  const download = p.waitForEvent('download')
  await p.locator('#save-report').click()
  const file = await download
  expect(file.suggestedFilename()).toBe('two-am-2026-12-10.png')
  const png = await readFile(await file.path())
  const img = await loadImage(png)
  expect([img.width, img.height]).toEqual([960, 1280])
  await expect.poll(() => shares.length).toBe(1)
})

test('未来信 · 超时重寄不重复，抵达前不返回原文，到期提示和拆信', async ({ start: p, house }) => {
  await join(p)
  await p.locator('#my-future').click()
  await p.locator('#write-future').click()
  const body = '把今天留下来。\n<明天>会更好吗？'
  await p.locator('#future-form textarea').fill(body)
  await p.locator('[data-days="30"]').click()
  await p.route(
    '**/api/future',
    async (route) => {
      const r = await route.fetch()
      expect(r.status()).toBe(200)
      await route.abort()
    },
    { times: 1 }
  )
  await p.locator('#seal').click()
  await expect(p.locator('dialog .feedback')).toContainText('连不上')
  await expect(p.locator('textarea')).toHaveValue(body)
  await p.locator('#seal').click()
  await expect(p.locator('.future-item')).toHaveCount(1)
  await expect(p.locator('.future-item')).toContainText('30 天后')
  await expect(p.locator('.future-item')).toContainText('封存中')
  await expect(p.locator('#content')).not.toContainText('把今天留下来')
  house.advance(30 * 86400000)
  await expect(p.locator('.future-item button')).toHaveText('拆信')
  await p.locator('.future-item button').click()
  await expect(p.locator('#paper')).toHaveText(body)
  await expect(p.locator('#due')).toBeHidden()
  await p.locator('#close').click()
  await expect(p.locator('#paper')).toHaveCount(0)
  await p.reload()
  await expect(p.locator('#home-label')).toHaveText('我的房间')
  await p.locator('#future').click()
  await expect(p.locator('.future-item button')).toHaveText('重读')
})

test('窄屏夜记 · 320 像素键盘访问、无横向溢出或 WCAG 严重问题', async ({ start: p }) => {
  await p.setViewportSize({ width: 320, height: 640 })
  await join(p)
  await p.locator('#close').click()
  for (const [trigger, ready] of [
    ['#moods', '#district'],
    ['#portrait', '#save-report'],
    ['#future', '#write-future'],
    ['#write-future', '#seal'],
  ]) {
    await p.locator(trigger).focus()
    await p.keyboard.press('Enter')
    await expect(p.locator(ready)).toBeVisible()
    expect(await p.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), trigger).toBe(
      true
    )
    const { violations } = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(
      violations
        .filter((v) => ['critical', 'serious'].includes(v.impact))
        .map((v) => [v.id, v.nodes.map((n) => n.target)]),
      trigger
    ).toEqual([])
    if (trigger !== '#future') await p.keyboard.press('Escape')
  }
})

test('慢网 · 访问统计挂起不挡访客看楼，个人接口失败可恢复', async ({ page: p, house }) => {
  await house.populate()
  let release
  const wait = new Promise((resolve) => {
    release = resolve
  })
  await p.route(
    '**/api/event',
    async (route) => {
      await wait
      await route.continue()
    },
    { times: 1 }
  )
  try {
    await p.goto(house.url)
    await expect(p.locator('#room-18')).toBeVisible({ timeout: 5000 })
  } finally {
    release()
  }
  await join(p)
  await p.route('**/api/portrait*', (route) => route.abort(), { times: 1 })
  await p.locator('#my-portrait').click()
  await p.getByRole('button', { name: '重新加载' }).click()
  await expect(p.locator('#print canvas')).toBeVisible()
})
