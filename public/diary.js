import { $, api, action, body, dialog, notify, run, show } from './common.js'
import { drawDistrict, drawEnvelope } from './diary-art.js'

const districts = [
  ['miss', '想念一个人', '想念', '#ff9fba'],
  ['work', '赶明天的工', '赶工', '#ffca72'],
  ['linger', '舍不得今天', '晚睡', '#bba6ff'],
  ['quiet', '放空一会儿', '放空', '#83d5ff'],
  ['hope', '期待明天', '期待', '#91ecb9'],
  ['rest', '想早点休息', '休息', '#ffad7e'],
]
const title = { moods: '深夜情绪地图', portrait: '我的夜猫报告', future: '寄给未来的我' }
const today = (ms) => new Date(ms + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ')

function valid(node) {
  return node.isConnected && dialog.open && dialog.dataset.kind === 'diary'
}
function retry(node, e, again) {
  if (!valid(node)) return
  const p = document.createElement('p')
  p.textContent = e.message || '暂时打不开，再试一次吧。'
  const b = document.createElement('button')
  b.textContent = '重新加载'
  b.onclick = again
  node.replaceChildren(p, b)
}
function visitor(section, app) {
  const copy =
    section === 'future'
      ? '寄一封只有自己能拆的信。7 天、30 天或 365 天后，回到原来的浏览器看看。'
      : '每扇窗都有自己的故事。住进来，就能看看近七天的到访和来信，留一张属于你的像素卡片。'
  show(
    title[section],
    `<canvas id="invitation" class="banner" width="264" height="88" aria-hidden="true"></canvas>
 <p class="explanation">${copy}</p><div class="actions">${action('diary-enroll', 'house', '点亮房间', 'gold')}</div>`,
    'diary',
  )
  drawEnvelope($('#invitation'), section === 'portrait')
  $('#diary-enroll').onclick = app.enroll
}
export function openPage(section, app) {
  const me = app.get().me
  if (!me && section !== 'moods') return visitor(section, app)
  show(title[section], '<div id="diary-live"><p class="small">请稍候…</p></div>', 'diary')
  const holder = $('#diary-live')
  const methods = { moods: map, portrait: report, future: future }
  methods[section](holder, me, app).catch((e) => retry(holder, e, () => openPage(section, app)))
}

async function map(holder, me, app) {
  let data = await api('moods')
  if (!valid(holder)) return
  let selected = Math.max(
    0,
    districts.findIndex(([key]) => key === data.mine),
  )
  holder.innerHTML = `<div class="town-banner">
 <canvas class="banner" width="264" height="116" id="district" aria-hidden="true"></canvas>
 <div class="town-controls">${districts.map(([key, , short, color], i) => `<button data-mood="${key}" style="--district:${color}" aria-label="${districts[i][1]}"><span>${short}</span><b></b></button>`).join('')}</div></div>
 <div class="field" id="mood-line"><strong></strong><span class="small"></span></div>
 <div class="actions"><button id="meet" type="button">去串门</button>
 ${action('choose-mood', me ? 'light' : 'house', me ? '公开这份心情' : '入住后选心情', 'gold')}</div>
 <div class="field"><span id="together"></span><button class="link" id="hourly">两点观察</button></div>
 <p class="small explanation" id="privacy">点一栋楼可以查看。公开后，亮灯时别人可从这里拜访你。关灯时隐藏，北京时间午夜或重启后清空。凌晨两点有至少 10 位亮灯住户公开心情时，分类人数会留在观察图上。</p>
 <div class="field" id="my-choice" hidden><span></span><button class="link" id="cancel-mood">撤下心情</button></div>`
  const scene = $('#district'),
    choices = [...holder.querySelectorAll('[data-mood]')]
  const label = $('#mood-line strong'),
    count = $('#mood-line span'),
    meet = $('#meet'),
    choose = $('#choose-mood'),
    cancel = $('#cancel-mood')
  let revision = 0,
    pending = false
  const ids = (i) => data.groups[i].ids
  const peers = () => ids(selected).filter((id) => id !== me)
  function paint() {
    const n = districts.map((_, i) => ids(i).length)
    drawDistrict(scene, n, selected)
    choices.forEach((b, i) => {
      b.setAttribute('aria-pressed', selected === i)
      b.querySelector('b').textContent = n[i]
      b.setAttribute('aria-label', districts[i][2] + n[i] + ' 人')
      b.setAttribute('aria-description', districts[i][1])
    })
    const [key, phrase] = districts[selected]
    const own = districts.find((d) => d[0] === data.mine)
    const matches = own ? data.groups.find((g) => g.key === data.mine).ids.filter((id) => id !== me) : []
    $('#together').textContent = own
      ? '今夜同频 · ' + (matches.length ? '还有 ' + matches.length + ' 人和你一样' : '还在等一位同伴')
      : '今夜同频 · ' + n.reduce((sum, k) => sum + k, 0) + ' 人公开了心情'
    label.textContent = phrase
    count.textContent = n[selected] ? n[selected] + ' 人亮着灯' : '还没有人亮灯'
    meet.hidden = !peers().length
    meet.textContent = '去串门'
    choose.hidden = data.mine === key || app.get().restricted
    $('#my-choice').hidden = !own
    $('#my-choice span').textContent = own
      ? '我的心情 · ' + own[1] + (app.get().rooms.some((r) => r.id === me && r.lit) ? '' : '（已关灯）')
      : ''
  }
  choices.forEach(
    (b, i) =>
      (b.onclick = () => {
        selected = i
        paint()
      }),
  )
  scene.onclick = (e) => {
    const rect = scene.getBoundingClientRect()
    selected = Math.min(5, Math.max(0, Math.floor((6 * (e.clientX - rect.left)) / rect.width)))
    paint()
  }
  async function sync() {
    const token = ++revision
    const next = await api('moods')
    if (!valid(holder) || token !== revision) return false
    data = next
    paint()
    return true
  }
  holder.addEventListener('sync', () => {
    if (!pending) {
      pending = true
      sync()
        .catch(() => {})
        .finally(() => {
          pending = false
        })
    }
  })
  function publish(button, mood) {
    if (!me) return app.enroll()
    run(button, async () => {
      pending = true
      const other = button === cancel ? choose : cancel
      other.disabled = true
      try {
        await api('moods', { expectedId: me, mood })
        if (!valid(holder)) return
        await sync()
        if (valid(holder)) notify(mood ? '心情已更新，亮灯时可见' : '已从地图上撤下')
      } finally {
        pending = false
        other.disabled = false
      }
    })
  }
  choose.onclick = () => publish(choose, districts[selected][0])
  cancel.onclick = () => publish(cancel, null)
  $('#hourly').onclick = () => app.openPorch('report')
  meet.onclick = () =>
    run(meet, async () => {
      const key = selected
      if (!(await sync()) || selected !== key) return
      const live = peers().filter((id) => app.get().rooms.some((r) => r.id === id))
      if (!live.length) return notify('邻居刚刚离开，稍后再来吧')
      app.visit(live[Math.floor(Math.random() * live.length)])
    })
  paint()
}

async function report(holder, me, app) {
  const [stats, { portrait, personality }] = await Promise.all([
    api('portrait?expectedId=' + me),
    import('./portrait.js'),
  ])
  if (!valid(holder)) return
  const room = app.get().rooms.find((r) => r.id === me)
  const name = personality(stats)
  const canvas = await portrait(stats, { ...room, weather: app.weather() })
  if (!valid(holder)) return
  holder.innerHTML = `<div id="print"></div>
  <div class="actions report-actions">${action('save-report', 'save', '保存夜猫卡', 'gold')}${action('share-report', 'link', '分享卡片')}</div>
  <p class="small explanation" id="basis"></p>
  <details id="method"><summary>称号怎么来的？</summary>
   <p class="small"></p>
   <p class="small">近七个北京时间自然日，按瓶子寄出日期计算。回信是你写过的回复，星星是你收到的。屏蔽和隐藏的信件不计入。称号仅供娱乐。</p>
  </details>`
  canvas.setAttribute('role', 'img')
  canvas.setAttribute(
    'aria-label',
    name.title +
      '。' +
      name.desc +
      '。近七天到访 ' +
      stats.days +
      ' 天，投瓶 ' +
      stats.sent +
      ' 封，收信 ' +
      stats.received +
      ' 封，回信 ' +
      stats.replies +
      ' 封，获星 ' +
      stats.stars +
      ' 颗。',
  )
  $('#print').append(canvas)
  $('#method p').textContent = name.reason
  $('#basis').textContent = '卡片会展示你的房间布置和七日计数，不含昵称、房号、心情或信件正文。'
  const save = $('#save-report')
  save.disabled = true
  $('#share-report').hidden = true
  const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!valid(holder)) return
  if (!png) throw new Error('卡片导出失败，请重试')
  const file = new File([png], 'two-am-' + stats.to + '.png', { type: 'image/png' })
  save.disabled = false
  save.onclick = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(png)
    link.download = file.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    app.shared()
    notify('已请求保存，欢迎分享你的夜猫卡')
  }
  const share = $('#share-report')
  const payload = { files: [file], title: '我的夜猫报告' }
  if (!navigator.share || !navigator.canShare?.(payload)) return
  share.hidden = false
  share.onclick = () =>
    run(share, async () => {
      try {
        await navigator.share(payload)
        app.shared()
      } catch (e) {
        if (e.name !== 'AbortError') notify('可以先保存卡片，再从相册分享')
      }
    })
}

async function future(holder, me, app) {
  const { letters } = await api('future?expectedId=' + me)
  if (!valid(holder)) return
  const ready = letters.filter((l) => l.ready && !l.read)
  holder.innerHTML = `<canvas class="banner" id="envelope" width="264" height="88" aria-hidden="true"></canvas>
 <div class="field postbar"><strong>${ready.length ? ready.length + ' 封等你拆开' : letters.length ? '我的信匣' : '留给以后的自己'}</strong>
 ${action('write-future', 'mail', letters.length ? '再写一封' : '写信', 'gold')}</div>
 <div id="future-list"></div><p class="small explanation">北京时间到期后，在这里拆信。信件加密保存，钥匙留在这个浏览器里。清除 Cookie、换设备或浏览器提前清理数据，都会失去信件。</p>`
  drawEnvelope($('#envelope'), !!ready.length)
  $('#write-future').onclick = () => compose(me, app)
  const list = $('#future-list')
  if (!letters.length) list.textContent = '一周、一个月，或是 365 天以后，你想让那时的自己记得什么？'
  for (const l of [...ready, ...letters.filter((l) => !l.ready || l.read)]) {
    const row = document.createElement('div')
    row.className = 'future-item'
    row.innerHTML = `<div><span>${l.days} 天后 · ${today(l.createdAt).slice(0, 10)} 寄出</span>
   <small>${today(l.opensAt)} 可拆</small></div>`
    if (l.ready) {
      const b = document.createElement('button')
      b.textContent = l.read ? '重读' : '拆信'
      if (!l.read) b.className = 'gold'
      b.onclick = () =>
        run(b, async () => {
          const letter = await api('future/open', { id: l.id, expectedId: me })
          if (!valid(holder)) return
          show(
            '过去的我来信了',
            `<p class="small">${today(letter.createdAt)} 寄出 · 北京时间</p><article id="paper" tabindex="0"></article>
    <div class="actions">${action('to-list', 'mail', '回到信匣') + action('again', 'star', '再写一封', 'gold')}</div>`,
            'diary',
          )
          $('#paper').textContent = letter.text
          $('#to-list').onclick = () => openPage('future', app)
          $('#again').onclick = () => compose(me, app)
          app.refresh()
        })
      row.append(b)
    } else {
      const tag = document.createElement('span')
      tag.textContent = '封存中'
      row.append(tag)
    }
    list.append(row)
  }
  holder.addEventListener('sync', () => {
    if (valid(holder) && app.get().due !== ready.length) openPage('future', app)
  })
}
function compose(me, app) {
  show(
    '写给未来的自己',
    `<form id="future-form" class="letter-form">
 <label>想给未来的我说什么？<textarea maxlength="1000" rows="6" required placeholder="今天的我，想跟你说……"></textarea></label>
 <div class="field"><span>多久后拆开</span><span class="small remaining">0 / 500</span></div>
 <div class="switches periods">${[7, 30, 365].map((d) => `<button type="button" aria-pressed="${d === 7}" data-days="${d}">${d} 天</button>`).join('')}</div>
 <p class="small">封好后不能修改或提前拆开。每天最多 3 封。请保留此浏览器的 Cookie，失去钥匙无法找回。</p>
 <div class="actions">${action('not-now', 'close', '返回信匣')}<button id="seal" class="gold" type="submit">封好这封信</button></div></form>`,
    'diary',
  )
  const form = $('#future-form'),
    input = form.querySelector('textarea'),
    tabs = [...form.querySelectorAll('[data-days]')]
  let days = 7,
    prior = '',
    clientId
  for (const tab of tabs)
    tab.onclick = () => {
      days = Number(tab.dataset.days)
      for (const b of tabs) b.setAttribute('aria-pressed', b === tab)
    }
  input.oninput = () => {
    const n = [...input.value.trim()].length
    form.querySelector('.remaining').textContent = n + ' / 500'
    input.setCustomValidity(n > 500 ? '最多 500 字' : '')
  }
  $('#not-now').onclick = () => openPage('future', app)
  form.onsubmit = (e) => {
    e.preventDefault()
    const text = input.value.trim()
    if (!text) return notify('写下想说的话吧')
    const signature = JSON.stringify([days, text])
    if (prior !== signature) {
      prior = signature
      clientId = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
    }
    run($('#seal'), async () => {
      input.readOnly = true
      const controls = [...tabs, $('#not-now')]
      controls.forEach((b) => (b.disabled = true))
      try {
        const letter = await api('future', { text, days, clientId, expectedId: me })
        if (!valid(form)) return
        openPage('future', app)
        notify('已封好，' + today(letter.opensAt) + ' 可拆')
      } finally {
        input.readOnly = false
        controls.forEach((b) => (b.disabled = false))
      }
    })
  }
}
