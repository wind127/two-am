import { $, action, api, dialog, notify, run, show } from './common.js'
import { conduct } from './letters.js'
import { drawPorch } from './porch-art.js'

const pages = { lamp: '留一盏灯', radio: '午夜电台', echo: '昨夜回音', report: '两点观察' }
const labels = {
  lamp: '有人接到了你的灯，说了声谢谢',
  radio: '有人喜欢你在电台说的话',
  note: '窗台多了一张便签',
  bottle: '一只漂流瓶到了',
  reply: '你寄出的信有了回音',
  star: '有人送了你一颗星',
}
const here = (el) => el.isConnected && dialog.open && dialog.dataset.kind === 'porch'

export function openWindow(tab, app, date, drafts = {}) {
  const me = app.get().me
  show(
    pages[tab],
    `<div id="porch-tabs" role="group" aria-label="屋顶夜话">
    ${Object.entries(pages)
      .map(([key, title]) => `<button data-page="${key}" aria-pressed="${key === tab}">${title}</button>`)
      .join('')}
    </div><div id="porch-view"><p class="small">正在打开…</p></div>`,
    'porch',
  )
  const holder = $('#porch-view')
  const change = (key) => openWindow(key, app, null, drafts)
  for (const btn of document.querySelectorAll('#porch-tabs button'))
    btn.onclick = () => change(btn.dataset.page)

  async function load() {
    if (tab === 'report') return observation(holder, app, date, change)
    if (app.get().restricted) {
      holder.textContent = '互动已暂停。两点观察仍然可以查看。'
      return
    }
    const data = await api('porch' + (me ? '?expectedId=' + me : ''))
    if (here(holder)) paint(data)
  }
  load().catch((e) => {
    if (!here(holder)) return
    holder.innerHTML = '<p></p><div class="actions"><button id="porch-retry">重新加载</button></div>'
    holder.querySelector('p').textContent = e.message || '暂时打不开。'
    $('#porch-retry').onclick = () => change(tab)
  })

  function paint(data) {
    const { night, mine } = data
    const myPost = mine[tab],
      received = data[tab]
    const lamp = tab === 'lamp'
    const draftKey = [me, night, tab].join('-')
    const hint = lamp ? '写给下一位路过的人' : '今晚的回答'
    holder.innerHTML =
      '<canvas class="banner" id="porch-scene" width="264" height="80" aria-hidden="true"></canvas>'
    drawPorch($('#porch-scene'), tab)
    const inner = document.createElement('div')
    holder.append(inner)
    const post = (button, path, more = {}) =>
      run(button, async () => {
        const controls = [...inner.querySelectorAll('button,textarea')]
        const restore = controls.map((el) => el.disabled)
        controls.forEach((el) => (el.disabled = true))
        try {
          const result = await api('porch/' + path, { expectedId: me, night, kind: tab, ...more })
          if (path === 'post') delete drafts[draftKey]
          if (!here(inner)) return
          paint(result)
          if (path === 'pick' && !result[tab])
            notify(lamp ? '暂时没有可接的灯。你可以先留一盏。' : '还没人投稿，来做第一位吧。')
          else if (path === 'pick' && received?.id === result[tab]?.id) notify('暂时只有这一段，晚点再听吧。')
          else if (path === 'post') notify(lamp ? '灯留好了，等一位路过的人。' : '已经播出，谢谢你的声音。')
          else if (path === 'thank') notify('这声谢谢，已经送到。')
          if (path === 'read') app.refresh()
        } finally {
          controls.forEach((el, i) => (el.disabled = restore[i]))
        }
      })
    if (tab === 'echo' && me) return echoes(inner, data, post, app, change)
    inner.innerHTML = `<h3 class="porch-title"></h3><p class="small porch-help"></p>`
    inner.querySelector('h3').textContent = lamp
      ? '你走了，灯还亮着。'
      : tab === 'echo'
        ? '再回来时，看看谁来过。'
        : data.topic
    inner.querySelector('p').textContent = lamp
      ? '匿名留一句话，七天内只给一位接灯的住户。每晚可留一盏、接一盏。'
      : tab === 'echo'
        ? '便签、回信、星星和邻居的感谢，都会在这里留下一份回音。'
        : '今晚一问。每位住户可匿名回答一次，文字会随机展示给其他住户。'
    if (!me) {
      inner.insertAdjacentHTML(
        'beforeend',
        `<div class="actions">${action('porch-move', 'house', '点亮房间', 'gold')}</div>`,
      )
      $('#porch-move').onclick = () => app.enroll(() => change(tab))
      return
    }
    if (received) {
      inner.insertAdjacentHTML(
        'beforeend',
        `<div class="dispatch"><div class="field small"><span>${lamp ? '有人为你留了一盏灯' : '一位夜猫的回答'}</span></div><blockquote></blockquote></div>`,
      )
      inner.querySelector('blockquote').textContent = received.text
      inner
        .querySelector('.dispatch .field')
        .append(conduct(tab, received.id, () => change(tab), app.refresh, me))
    }
    const buttons = document.createElement('div')
    buttons.className = 'actions porch-buttons'
    inner.append(buttons)
    if (!received || !lamp)
      buttons.innerHTML = action(
        'porch-pick',
        lamp ? 'lantern' : 'sound',
        lamp ? '接一盏灯' : received ? '换一段' : '随机收听',
      )
    if (received)
      buttons.insertAdjacentHTML(
        'beforeend',
        received.thanked
          ? '<span class="thanked">已送出感谢</span>'
          : action('porch-thank', 'star', '说声谢谢', 'gold'),
      )
    if ($('#porch-pick')) $('#porch-pick').onclick = (e) => post(e.currentTarget, 'pick')
    if ($('#porch-thank'))
      $('#porch-thank').onclick = (e) => post(e.currentTarget, 'thank', { id: received.id })
    if (myPost) {
      inner.insertAdjacentHTML(
        'beforeend',
        `<div class="my-line"><small>${lamp ? '我留下的灯' : '我在电台说'}</small><p></p></div>`,
      )
      inner.querySelector('.my-line p').textContent = myPost.text
    } else {
      inner.insertAdjacentHTML(
        'beforeend',
        `<form class="letter-form" id="porch-post">
       <label>${hint}<textarea rows="2" required maxlength="160" placeholder="${lamp ? '如果你也刚下班，记得吃点热的。' : '这一刻，我想说……'}"></textarea></label>
       <div class="field"><small class="remaining"></small><button class="gold" type="submit">${lamp ? '把灯留下' : '匿名投稿'}</button></div></form>`,
      )
      const input = $('#porch-post textarea')
      input.value = drafts[draftKey] || ''
      input.oninput = () => {
        drafts[draftKey] = input.value
        const size = [...input.value.trim()].length
        inner.querySelector('.remaining').textContent = size + ' / 80'
        input.setCustomValidity(size > 80 ? '最多 80 字' : '')
      }
      input.oninput()
      $('#porch-post').onsubmit = (e) => {
        e.preventDefault()
        if (!input.value.trim()) return notify('写一句想说的话吧。')
        post(e.currentTarget.querySelector('button'), 'post', { text: input.value.trim() })
      }
    }
    inner.insertAdjacentHTML(
      'beforeend',
      '<p class="small porch-help">北京时间 06:00 换夜。收到的文字当晚可看。服务器明文保存，请勿留下个人信息。</p>',
    )
  }
}

function echoes(inner, data, post, app, change) {
  const ids = data.echoes.filter((e) => !e.read).map((e) => e.id)
  inner.innerHTML = `<div class="field"><h3 class="porch-title">${data.unread ? data.unread + ' 条新回音' : '昨夜的窗边'}</h3>
    ${ids.length ? '<button class="link" id="read-echoes">本页已读</button>' : ''}</div>
    <p class="small porch-help">${data.echoes.length ? '按北京时间显示，未读优先。标为已读不会拆开漂流瓶。' : '还没有人留下回音。试试为下一位住户留一盏灯。'}</p>`
  if (ids.length) $('#read-echoes').onclick = (e) => post(e.currentTarget, 'read', { ids })
  if (!data.echoes.length) {
    inner.insertAdjacentHTML(
      'beforeend',
      `<div class="actions">${action('leave-one', 'lantern', '留一盏灯', 'gold')}</div>`,
    )
    $('#leave-one').onclick = () => change('lamp')
  }
  for (const e of data.echoes) {
    const row = document.createElement('button')
    row.className = 'echo-line'
    const time = new Date(e.createdAt + 8 * 3600000).toISOString().slice(5, 16).replace('T', ' ')
    row.innerHTML = `<span>${labels[e.kind]}</span><small>${e.read ? '' : '未读 · '}${time}</small>`
    row.onclick = () => {
      if (e.kind === 'note') app.visit(app.get().me)
      else if (e.kind === 'lamp' || e.kind === 'radio') change(e.kind)
      else app.openSea()
    }
    inner.append(row)
  }
}

async function observation(holder, app, date, change) {
  const { report } = await api('observation' + (date ? '?date=' + encodeURIComponent(date) : ''))
  if (!here(holder)) return
  if (!report) {
    holder.innerHTML = `<canvas class="banner" width="264" height="80" aria-hidden="true"></canvas>
      <h3 class="porch-title">等第一张两点观察</h3>
      <p>每天北京时间凌晨两点，数一数公寓里还亮着多少盏灯。现在可以先看看谁和你心情相同。</p>
      <div class="actions">${action('see-moods', 'town', '今夜同频', 'gold')}</div>`
    drawPorch(holder.querySelector('canvas'), 'lamp')
    $('#see-moods').onclick = () => app.openDiary('moods')
    return
  }
  const { drawObservation } = await import('./observation-art.js')
  await document.fonts?.load('16px Pixel', '夜猫公寓').catch(() => {})
  const canvas = drawObservation(document.createElement('canvas'), report)
  const blob = await new Promise((done) => canvas.toBlob(done))
  if (!blob) throw new Error('图片生成失败，请重试。')
  if (!here(holder)) return
  const info = report.counts
    ? report.counts.map((n, i) => ['想念', '赶工', '晚睡', '放空', '期待', '休息'][i] + n + '人').join('，')
    : '自愿公开心情的人数不足十人。'
  const url = URL.createObjectURL(blob)
  const image = new Image()
  image.alt = report.date + ' 凌晨两点，' + report.online + ' 位住户亮灯。' + info
  image.src = url
  image.id = 'observation'
  holder.replaceChildren(image)
  const cleanup = new MutationObserver(() => {
    if (image.isConnected) return
    URL.revokeObjectURL(url)
    cleanup.disconnect()
  })
  cleanup.observe(dialog, { childList: true, subtree: true })
  holder.insertAdjacentHTML(
    'beforeend',
    `<div class="actions">
    ${action('save-observation', 'save', '保存图片', 'gold')}
    ${action('copy-observation', 'link', '复制链接')}
    </div><p class="small porch-help">只统计本公寓亮灯的真实住户。样本少于十份时不展示心情分类。也可以长按上图保存。</p>`,
  )
  const filename = 'night-' + report.date + '.png'
  const link = location.origin + location.pathname + '?from=report&date=' + report.date
  $('#copy-observation').onclick = async () => {
    try {
      await navigator.clipboard.writeText(link)
      app.shared()
      notify('已复制这一天的观察链接')
    } catch {
      if (!here(holder)) return
      const input = holder.querySelector('input') || document.createElement('input')
      input.readOnly = true
      input.setAttribute('aria-label', '观察链接')
      input.value = link
      holder.append(input)
      input.select()
      notify('请手动复制选中的链接')
    }
  }
  $('#save-observation').onclick = () => {
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.click()
    app.shared()
  }
  if (typeof File === 'function' && navigator.share && navigator.canShare) {
    const payload = {
      files: [new File([blob], filename, { type: 'image/png' })],
      title: '凌晨两点，还有谁没睡？',
    }
    if (navigator.canShare(payload)) {
      const native = document.createElement('button')
      native.textContent = '分享图片'
      native.className = 'link'
      native.onclick = () =>
        run(native, async () => {
          try {
            await navigator.share(payload)
            app.shared()
          } catch (e) {
            if (e.name !== 'AbortError') notify('请长按图片保存后分享。')
          }
        })
      holder.append(native)
    }
  }
  if (date) {
    const latest = document.createElement('button')
    latest.className = 'link'
    latest.textContent = '看最近一期'
    latest.onclick = () => change('report')
    holder.append(latest)
  }
}
