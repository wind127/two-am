import { $, api, action, dialog, notify, run, show } from './common.js'
import { drawDistrict, drawEnvelope } from './diary-art.js'
import { t, isEnglish, isSolo, locale } from './i18n.js'

function title(section) {
  return {
    moods: t('深夜情绪地图', 'Mood Map'),
    portrait: t('我的夜猫报告', 'Night Owl Report'),
    future: t('寄给未来的我', 'Future Letters'),
  }[section]
}

// Use the same time zone as the delivery schedule, regardless of the interface language.
function stamp(ms, dateOnly = false) {
  if (!isEnglish()) return new Date(ms + 8 * 3600000).toISOString().slice(0, dateOnly ? 10 : 16).replace('T', ' ')
  return new Date(ms).toLocaleString(locale(), {
    timeZone: 'Asia/Shanghai',
    dateStyle: 'medium',
    timeStyle: dateOnly ? undefined : 'short',
  })
}

function valid(node) {
  return node.isConnected && dialog.open && dialog.dataset.kind === 'diary'
}
function retry(node, e, again) {
  if (!valid(node)) return
  const p = document.createElement('p')
  p.textContent = e.message || t('暂时打不开，再试一次吧。', "Couldn't open this page. Please try again.")
  const b = document.createElement('button')
  b.textContent = t('重新加载', 'Try again')
  b.onclick = again
  node.replaceChildren(p, b)
}
function visitor(section, app) {
  const copy =
    section === 'future'
      ? isSolo()
        ? t('寄一封只有自己能拆的信。封好信后，回楼顶试试快进时间。', 'Send a letter to yourself. Seal it, then go back to the rooftop to skip ahead.')
        : t('寄一封只有自己能拆的信。7 天、30 天或 365 天后，回到原来的浏览器看看。', 'Write a letter only you can open. Return in 7, 30 or 365 days using the same browser.')
      : t('每扇窗都有自己的故事。住进来，就能看看近七天的到访和来信，留一张属于你的像素卡片。', 'Every window has a story. Move in to see your visits and letters from the past week on a pixel art card you can keep.')
  show(
    title(section),
    `<canvas id="invitation" class="banner" width="264" height="88" aria-hidden="true"></canvas>
 <p class="explanation">${copy}</p><div class="actions">${action('diary-enroll', 'house', t('点亮房间', 'Light Up My Room'), 'gold')}</div>`,
    'diary',
  )
  drawEnvelope($('#invitation'), section === 'portrait')
  $('#diary-enroll').onclick = app.enroll
}
export function openPage(section, app) {
  const me = app.get().me
  if (!me && section !== 'moods') return visitor(section, app)
  show(title(section), `<div id="diary-live"><p class="small">${t('请稍候…', 'Loading…')}</p></div>`, 'diary')
  const holder = $('#diary-live')
  const methods = { moods: map, portrait: report, future: future }
  methods[section](holder, me, app).catch((e) => retry(holder, e, () => openPage(section, app)))
}

async function map(holder, me, app) {
  let data = await api('moods')
  if (!valid(holder)) return
  const districts = [
    ['miss', t('想念一个人', 'Missing someone'), t('想念', 'Miss'), '#ff9fba'],
    ['work', t('赶明天的工', 'Racing a deadline'), t('赶工', 'Work'), '#ffca72'],
    ['linger', t('舍不得今天', 'Not ready to end the day'), t('晚睡', 'Stay'), '#bba6ff'],
    ['quiet', t('放空一会儿', 'Letting my mind wander'), t('放空', 'Drift'), '#83d5ff'],
    ['hope', t('期待明天', 'Looking forward to tomorrow'), t('期待', 'Hope'), '#91ecb9'],
    ['rest', t('想早点休息', 'Ready for bed'), t('休息', 'Rest'), '#ffad7e'],
  ]
  const publishLabel = isSolo() ? t('模拟亮灯', 'Try it out') : t('公开这份心情', 'Share this mood')
  const privacy = isSolo()
    ? t('这张地图只模拟了两位邻居。你选择的心情仅在当前试住中显示。', 'This map has two fictional neighbors. Only you can see the mood you pick in this preview.')
    : t(
        '点一栋楼可以查看。公开后，亮灯时别人可从这里拜访你。关灯时隐藏，北京时间午夜或重启后清空。凌晨两点有至少 10 位亮灯住户公开心情时，分类人数会留在观察图上。',
        'Tap a building to explore. If you share a mood, neighbors can visit from the map while your light is on. Your mood is hidden when you switch it off and cleared at midnight Beijing time or when the server restarts. The 2 AM Recap saves counts by mood only if at least 10 residents with their lights on have shared one.',
      )
  let selected = Math.max(
    0,
    districts.findIndex(([key]) => key === data.mine),
  )
  holder.innerHTML = `<div class="town-banner">
 <canvas class="banner" width="264" height="116" id="district" aria-hidden="true"></canvas>
 <div class="town-controls">${districts.map(([key, , short, color], i) => `<button data-mood="${key}" style="--district:${color}" aria-label="${districts[i][1]}"><span>${short}</span><b></b></button>`).join('')}</div></div>
 <div class="field" id="mood-line"><strong></strong><span class="small"></span></div>
 <div class="actions"><button id="meet" type="button">${t('去串门', 'Visit')}</button>
 ${action('choose-mood', me ? 'light' : 'house', me ? publishLabel : t('入住后选心情', 'Move in to pick a mood'), 'gold')}</div>
 <div class="field"><span id="together"></span><button class="link" id="hourly">${t('两点观察', '2 AM Recap')}</button></div>
 <p class="small explanation" id="privacy">${privacy}</p>
 <div class="field" id="my-choice" hidden><span></span><button class="link" id="cancel-mood">${t('撤下心情', 'Remove mood')}</button></div>`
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
      b.setAttribute('aria-label', t(districts[i][2] + n[i] + ' 人', `${districts[i][2]}, ${n[i]} ${n[i] === 1 ? 'person' : 'people'}`))
      b.setAttribute('aria-description', districts[i][1])
    })
    const [key, phrase] = districts[selected]
    const own = districts.find((d) => d[0] === data.mine)
    const matches = own ? data.groups.find((g) => g.key === data.mine).ids.filter((id) => id !== me) : []
    const total = n.reduce((sum, k) => sum + k, 0)
    $('#together').textContent = t('今夜同频 · ', 'In Sync Tonight · ') + (own
      ? matches.length
        ? t('还有 ' + matches.length + ' 人和你一样', matches.length === 1 ? '1 other feels the same' : matches.length + ' others feel the same')
        : t('还在等一位同伴', 'Waiting for company')
      : t(total + ' 人公开了心情', total === 1 ? '1 mood shared' : total + ' moods shared'))
    label.textContent = phrase
    count.textContent = n[selected]
      ? t(n[selected] + ' 人亮着灯', n[selected] === 1 ? '1 light on' : n[selected] + ' lights on')
      : t('还没有人亮灯', 'No lights on')
    meet.hidden = !peers().length
    choose.hidden = data.mine === key || app.get().restricted
    $('#my-choice').hidden = !own
    $('#my-choice span').textContent = own
      ? t('我的心情 · ', 'My mood · ') + own[1] + (app.get().rooms.some((r) => r.id === me && r.lit) ? '' : t('（已关灯）', ' (light off)'))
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
    const requestId = ++revision
    const next = await api('moods')
    if (!valid(holder) || requestId !== revision) return false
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
        if (valid(holder)) notify(mood ? t('心情已更新，亮灯时可见', 'Mood updated. Visible while your light is on.') : t('已从地图上撤下', 'Mood removed from the map.'))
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
      if (!live.length) return notify(t('邻居刚刚离开，稍后再来吧', 'Your neighbor just left. Try again later.'))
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
  <div class="actions report-actions">${action('save-report', 'save', t('保存夜猫卡', 'Save card'), 'gold')}${action('share-report', 'link', t('分享卡片', 'Share card'))}</div>
  <p class="small explanation" id="basis"></p>
  <details id="method"><summary>${t('称号怎么来的？', 'How did I get this title?')}</summary>
   <p class="small"></p>
   <p class="small">${t('近七个北京时间自然日，按瓶子寄出日期计算。回信是你写过的回复，星星是你收到的。屏蔽和隐藏的信件不计入。称号仅供娱乐。', 'We count bottles sent in the last seven calendar days, Beijing time. Replies are ones you wrote, and stars are ones you received. We exclude blocked and hidden letters. Titles are just for fun.')}</p>
  </details>`
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', t(
    `${name.title}。${name.desc}近七天到访 ${stats.days} 天，投瓶 ${stats.sent} 封，收信 ${stats.received} 封，回信 ${stats.replies} 封，获星 ${stats.stars} 颗。`,
    `${name.title}. ${name.desc} Past seven days. Days visited ${stats.days}, bottles sent ${stats.sent}, letters received ${stats.received}, replies written ${stats.replies}, stars received ${stats.stars}.`,
  ))
  $('#print').append(canvas)
  $('#method p').textContent = name.reason
  $('#basis').textContent = (isSolo() ? t('单人试住。', 'Solo preview. ') : '') +
    t('卡片会展示你的房间布置和七日计数，不含昵称、房号、心情或信件正文。', 'Your card shows your room decor and seven-day totals. It leaves out your nickname, room number, mood and letters.')
  const save = $('#save-report')
  save.disabled = true
  $('#share-report').hidden = true
  const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!valid(holder)) return
  if (!png) throw new Error(t('卡片导出失败，请重试', "Couldn't export the card. Please try again."))
  const file = new File([png], 'two-am-' + stats.to + '.png', { type: 'image/png' })
  save.disabled = false
  save.onclick = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(png)
    link.download = file.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    app.shared()
    notify(t('已请求保存，欢迎分享你的夜猫卡', 'Download requested. Feel free to share your card.'))
  }
  const share = $('#share-report')
  const payload = { files: [file], title: title('portrait') }
  if (!navigator.share || !navigator.canShare?.(payload)) return
  share.hidden = false
  share.onclick = () =>
    run(share, async () => {
      try {
        await navigator.share(payload)
        app.shared()
      } catch (e) {
        if (e.name !== 'AbortError') notify(t('可以先保存卡片，再从相册分享', 'Save your card first, then share it from your photos.'))
      }
    })
}

async function future(holder, me, app) {
  const { letters } = await api('future?expectedId=' + me)
  if (!valid(holder)) return
  const ready = letters.filter((l) => l.ready && !l.read)
  const heading = ready.length
    ? t(ready.length + ' 封等你拆开', ready.length + ' ready to open')
    : letters.length ? t('我的信匣', 'My letters') : t('留给以后的自己', 'For my future self')
  const privacy = isSolo()
    ? t('试住信件仅暂存在本页。回到楼顶快进时间即可拆信，刷新后所有内容消失。', 'Preview letters stay on this page. Skip ahead on the rooftop to open them. Refreshing clears everything.')
    : t('北京时间到期后，在这里拆信。信件加密保存，钥匙留在这个浏览器里。清除 Cookie、换设备或浏览器提前清理数据，都会失去信件。', 'Open letters here at the time shown, Beijing time. Letters are encrypted and this browser holds the key. Switching devices or clearing cookies, even automatically, means losing access.')
  holder.innerHTML = `<canvas class="banner" id="envelope" width="264" height="88" aria-hidden="true"></canvas>
 <div class="field postbar"><strong>${heading}</strong>
 ${action('write-future', 'mail', letters.length ? t('再写一封', 'Write another') : t('写信', 'Write a letter'), 'gold')}</div>
 <div id="future-list"></div><p class="small explanation">${privacy}</p>`
  drawEnvelope($('#envelope'), !!ready.length)
  $('#write-future').onclick = () => compose(me, app)
  const list = $('#future-list')
  if (!letters.length) list.textContent = t('一周、一个月，或是 365 天以后，你想让那时的自己记得什么？', 'A week, a month, or a year from now, what would you like to remember?')
  for (const l of [...ready, ...letters.filter((l) => !l.ready || l.read)]) {
    const row = document.createElement('div')
    row.className = 'future-item'
    const sent = stamp(l.createdAt, true)
    const opens = stamp(l.opensAt)
    row.innerHTML = `<div><span>${t(`${l.days} 天后 · ${sent} 寄出`, `${l.days} days · Sent ${sent}`)}</span>
   <small>${t(opens + ' 可拆', 'Available ' + opens)}</small></div>`
    if (l.ready) {
      const b = document.createElement('button')
      b.textContent = l.read ? t('重读', 'Reread') : t('拆信', 'Open')
      if (!l.read) b.className = 'gold'
      b.onclick = () =>
        run(b, async () => {
          const letter = await api('future/open', { id: l.id, expectedId: me })
          if (!valid(holder)) return
          const sentAt = stamp(letter.createdAt)
          show(
            t('过去的我来信了', 'A letter from my past self'),
            `<p class="small">${t(sentAt + ' 寄出 · 北京时间', 'Sent ' + sentAt + ' · Beijing time')}</p><article id="paper" tabindex="0"></article>
    <div class="actions">${action('to-list', 'mail', t('回到信匣', 'My letters')) + action('again', 'star', t('再写一封', 'Write another'), 'gold')}</div>`,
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
      tag.textContent = t('封存中', 'Sealed')
      row.append(tag)
    }
    list.append(row)
  }
  holder.addEventListener('sync', () => {
    if (valid(holder) && app.get().due !== ready.length) openPage('future', app)
  })
}
function compose(me, app) {
  const reminder = isSolo()
    ? t('回到楼顶可以快进时间，刷新后重置。请勿输入隐私。', 'Skip ahead on the rooftop. Refreshing resets the preview. Keep personal details out.')
    : t('请保留此浏览器的 Cookie，失去钥匙无法找回。', 'Keep cookies in this browser. Without the key, your letters are lost for good.')
  show(
    t('写给未来的自己', 'To my future self'),
    `<form id="future-form" class="letter-form">
 <label>${t('想给未来的我说什么？', 'What would you tell your future self?')}<textarea maxlength="1000" rows="6" required placeholder="${t('今天的我，想跟你说……', 'Dear future me…')}"></textarea></label>
 <div class="field"><span>${t('多久后拆开', 'Open in')}</span><span class="small remaining">0 / 500</span></div>
 <div class="switches periods">${[7, 30, 365].map((d) => `<button type="button" aria-pressed="${d === 7}" data-days="${d}">${d} ${t('天', 'days')}</button>`).join('')}</div>
 <p class="small">${t('封好后不能修改或提前拆开。每天最多 3 封。', "You can't edit sealed letters or open them early. Up to 3 per day. ")}${reminder}</p>
 <div class="actions">${action('not-now', 'close', t('返回信匣', 'My letters'))}<button id="seal" class="gold" type="submit">${t('封好这封信', 'Seal letter')}</button></div></form>`,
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
    input.setCustomValidity(n > 500 ? t('最多 500 字', 'Up to 500 characters') : '')
  }
  $('#not-now').onclick = () => openPage('future', app)
  form.onsubmit = (e) => {
    e.preventDefault()
    const text = input.value.trim()
    if (!text) return notify(t('写下想说的话吧', 'Write a message first.'))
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
        const opens = stamp(letter.opensAt)
        notify(t('已封好，' + opens + ' 可拆', 'Sealed. Opens ' + opens + ' Beijing time.'))
      } finally {
        input.readOnly = false
        controls.forEach((b) => (b.disabled = false))
      }
    })
  }
}
