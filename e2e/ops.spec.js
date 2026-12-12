import { test, expect } from '@playwright/test'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { openHouse } from '../lib/house.js'
import { createDesk } from '../scripts/ops.js'

test('值班室 · 320 窄屏举报、核对内容、确认隐藏并读取两个统计面板', async ({ page }) => {
  const path = 'file:' + randomUUID() + '?mode=memory&cache=shared'
  const house = openHouse(path, [])
  const db = new DatabaseSync(path)
  const { server, key } = createDesk(db)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port + '/'
  try {
    const send = (user, path, body) =>
      house.handle({ user, path: '/api/' + path, method: 'POST', body, ip: 'localhost', time: Date.now() })
    const { id } = send('owner', 'room', {
      name: '试住',
      message: '<b>来自猫的问候</b>',
      theme: 0,
      layout: 0,
      activity: 1,
      pet: 0,
      avatar: 1,
      music: 1,
      decor: 0,
    })
    send('viewer', 'report', { kind: 'room', id, reason: '垃圾广告' })
    await page.setViewportSize({ width: 320, height: 680 })
    await page.goto(url + '#' + key)
    await expect(page.locator('#notice')).toContainText('待处理 1 条')
    expect(page.url()).toBe(url)
    await page.getByText('查看内容', { exact: true }).click()
    await expect(page.locator('blockquote')).toContainText('<b>来自猫的问候</b>')
    await expect(page.locator('blockquote b')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(
      0,
    )
    await page.getByRole('button', { name: '隐藏', exact: true }).click()
    await page.getByRole('button', { name: '确认隐藏' }).click()
    await expect(page.locator('#notice')).toContainText('已隐藏')
    await page.locator('#filter').selectOption('hidden')
    await expect(page.locator('article')).toContainText('已隐藏')
    for (const [view, copy] of [
      ['night', '次夜回访'],
      ['calendar', '次日留存'],
      ['night', '次夜回访'],
    ]) {
      await page.locator('[data-view=' + view + ']').click()
      await expect(page.locator('iframe')).toHaveAttribute('sandbox', '')
      await expect(page.frameLocator('iframe').locator('body')).toContainText(copy)
    }
    await page.locator('#update').click()
    await expect(page.frameLocator('iframe').locator('body')).toContainText('次夜回访')
    await page.locator('[data-view=reviews]').click()
    await expect(page.locator('iframe')).toHaveCount(0)
    await expect(page.locator('article')).toContainText('已隐藏')
  } finally {
    server.close()
    server.closeAllConnections()
    db.close()
    house.close()
  }
})
