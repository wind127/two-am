import { test as base, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { loadImage } from '@napi-rs/canvas'
import { createHouseServer } from '../server.js'
import { seeds } from '../public/seeds.js'

const test = base.extend({
  house: async ({ page }, use) => {
    let now = Date.parse('2026-12-13T01:59:59+08:00')
    const server = createHouseServer({ database: ':memory:', seeds, now: () => now })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const url = 'http://127.0.0.1:' + server.address().port
    const errors = []
    const open = async (p) => {
      p.on('pageerror', (e) => errors.push(e.message))
      await p.goto(url)
      await expect(p.locator('#rooms button').first()).toBeVisible()
    }
    try {
      await open(page)
      await use({ url, open, capture: () => (now += 1000) })
      expect(errors).toEqual([])
    } finally {
      server.close()
      server.closeAllConnections()
    }
  },
})

async function enroll(p, name, tab = 'lamp') {
  await p.locator('#porch').click()
  if (tab !== 'lamp') await p.locator('[data-page=' + tab + ']').click()
  await p.locator('#porch-move').click()
  await p.getByLabel('昵称').fill(name)
  await p.locator('#roomForm .gold').click()
  await expect(p.locator('#porch-post textarea')).toBeVisible()
  await expect(p.locator('[data-page=' + tab + ']')).toHaveAttribute('aria-pressed', 'true')
}
async function publish(p, text) {
  await p.locator('#porch-post textarea').fill(text)
  await p.locator('#porch-post button').click()
  await expect(p.locator('.my-line p')).toHaveText(text)
}

test('两位住户 · 领取、调频、感谢、回音已读与双向屏蔽', async ({ page: a, house, browser }) => {
  const b = await browser.newPage()
  try {
    await enroll(a, '台阶上的人')
    await publish(a, '夜路上有一盏 <灯> & 一只猫。')
    await a.locator('[data-page=radio]').click()
    await publish(a, '今晚的风，像在弹琴。')
    await house.open(b)
    await enroll(b, '路过的听众', 'radio')
    for (const [kind, text] of [['radio', '今晚的风，像在弹琴。'], ['lamp', '夜路上有一盏 <灯> & 一只猫。']]) {
      if (kind === 'lamp') await b.locator('[data-page=lamp]').click()
      await b.locator('#porch-pick').click()
      await expect(b.locator('.dispatch blockquote')).toHaveText(text)
      await expect(b.locator('#porch-view')).not.toContainText('台阶上的人')
      await b.locator('#porch-thank').click()
      await expect(b.locator('.thanked')).toBeVisible()
    }
    await a.reload()
    await expect(a.locator('#echo-count')).toHaveText('2')
    await a.locator('#porch').click()
    await expect(a.locator('.echo-line')).toHaveCount(2)
    await expect(a.locator('#porch-view')).toContainText('有人接到了你的灯')
    await expect(a.locator('#porch-view')).toContainText('有人喜欢你在电台说的话')
    await expect(a.locator('#porch-view')).not.toContainText('路过的听众')
    await a.locator('#read-echoes').click()
    await expect(a.locator('#read-echoes')).toHaveCount(0)
    await a.locator('#close').click()
    await expect(a.locator('#echo-count')).toBeHidden()
    await b.locator('.dispatch .conduct').click()
    await b.locator('#report-form [type=submit]').click()
    await expect(b.locator('#report-form')).toContainText('已提交')
    await b.locator('#block').click()
    await expect(b.locator('dialog')).not.toBeVisible()
    await expect(b.locator('#rooms button')).toHaveCount(19)
    await b.locator('#porch').click()
    await expect(b.locator('#porch-pick')).toBeVisible()
    await expect(b.locator('.dispatch')).toHaveCount(0)
    await a.reload()
    await expect(a.locator('#rooms button')).toHaveCount(19)
    await a.locator('#porch').click()
    await a.locator('[data-page=echo]').click()
    await expect(a.locator('#leave-one')).toBeVisible()
  } finally {
    await b.close()
  }
})

test('留灯断网 · 草稿分栏保留，服务已收到但响应丢失时重发仍是一盏', async ({ page: p, house }) => {
  await enroll(p, '风车')
  const draft = '不用赶路，歇一歇吧。'
  const field = p.locator('#porch-post textarea')
  const submit = p.locator('#porch-post button')
  await field.fill(draft)
  await p.route('**/api/porch/post', (route) => route.abort(), { times: 1 })
  await submit.click()
  await expect(p.locator('dialog .feedback')).toContainText('连不上')
  await expect(field).toHaveValue(draft)
  await p.locator('[data-page=radio]').click()
  await expect(field).toHaveValue('')
  await p.locator('[data-page=lamp]').click()
  await expect(field).toHaveValue(draft)
  let first
  await p.route('**/api/porch/post', async (route) => {
    first = (await (await route.fetch()).json()).mine.lamp.id
    await route.abort()
  }, { times: 1 })
  await submit.click()
  await expect(p.locator('dialog .feedback')).toContainText('连不上')
  await expect(field).toHaveValue(draft)
  const pending = p.waitForResponse(house.url + '/api/porch/post')
  await submit.click()
  expect((await (await pending).json()).mine.lamp.id).toEqual(first)
  await expect(p.locator('.my-line p')).toHaveText(draft)
  await expect(field).toHaveCount(0)
})

test.describe('模拟微信内置浏览器', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile MicroMessenger/8.0', viewport: { width: 390, height: 844 } })
  test('两点观察 · 下载 PNG、手动复制与日期分享入口', async ({ page: p, house }) => {
    await enroll(p, '匿名的灯')
    await p.locator('[data-page=report]').click()
    await expect(p.locator('#see-moods')).toBeVisible()
    house.capture()
    await p.locator('[data-page=report]').click()
    await expect(p.locator('#observation')).toHaveAttribute('alt', /2026-12-13.*1 位住户.*不足十人/)
    await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
    await p.locator('#copy-observation').click()
    const link = p.getByLabel('观察链接')
    const href = house.url + '/?from=report&date=2026-12-13'
    await expect(link).toHaveValue(href)
    expect(await link.evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd))).toEqual(href)
    const save = p.waitForEvent('download')
    await p.locator('#save-observation').click()
    const file = await save
    expect(file.suggestedFilename()).toBe('night-2026-12-13.png')
    const img = await loadImage(await readFile(await file.path()))
    expect([img.width, img.height]).toEqual([1080, 1440])
    await p.goto(href)
    await expect(p.locator('#observation')).toHaveAttribute('alt', /2026-12-13/)
    await expect(p.locator('#porch-view')).not.toContainText('匿名的灯')
    await expect(p.locator('[data-page=report]')).toHaveAttribute('aria-pressed', 'true')
  })
})

test('320 像素屋顶夜话 · 键盘切换、长句、回音及四页 WCAG 检查', async ({ page: p, house, request }) => {
  await p.setViewportSize({ width: 320, height: 640 })
  await enroll(p, '向风')
  const post = async (path, data) => {
    const response = await request.post(house.url + '/api/' + path, { data })
    expect(response.ok()).toBeTruthy()
    return response.json()
  }
  const { id } = await post('room', {
    name: '远处', message: '', theme: 0, layout: 1, activity: 0, avatar: 0, music: 0, pet: 1, decor: 0,
  })
  await post('porch/post', { expectedId: id, night: '2026-12-12', kind: 'lamp', text: 'X'.repeat(80) })
  await post('notes', { id: 19, text: '记得早点睡。' })
  house.capture()
  await p.locator('#porch-pick').click()
  for (const [tab, ready] of [['lamp', '.dispatch'], ['radio', '#porch-pick'], ['echo', '.echo-line'], ['report', '#observation']]) {
    if (tab !== 'lamp') await p.locator('[data-page=' + tab + ']').press('Enter')
    await expect(p.locator(ready)).toBeVisible()
    for (const selector of ['dialog', '#porch-view'])
      expect(await p.locator(selector).evaluate((el) => el.scrollWidth <= el.clientWidth + 1), tab + selector).toBe(true)
    const { violations } = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(violations.filter((v) => ['serious','critical'].includes(v.impact))
      .map((v) => [v.id, v.nodes.map((n) => n.target)]), tab).toEqual([])
  }
})
