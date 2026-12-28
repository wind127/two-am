import { $, action, api, dialog, notify, run, show } from './common.js'
import { conduct } from './letters.js'
import { drawPorch } from './porch-art.js'
import { isEnglish, isSolo, t } from './i18n.js'

// Match the fixed prompts in lib/porch.js by text. The server chooses tonight’s
// question for everyone, regardless of the visitor’s language or time zone.
const questions = {
  '今天有什么小事，值得给自己一颗星？': 'What little thing earned you a star today?',
  '如果窗外有一班夜车，你想坐到哪一站？': 'If a night train stopped outside, where would you get off?',
  '此刻，你的窗外能听见什么？': 'What can you hear outside your window right now?',
  '你想把今晚的第一声晚安，留给谁？': 'Who would you like to say goodnight to first tonight?',
  '如果明天可以慢一点，你想先做什么？': 'If you could take it slow tomorrow, what would you do first?',
  '哪一口宵夜让你想起了家？': 'What midnight snack reminds you of home?',
  '最近一次笑出声，是为了什么？': 'What last made you laugh out loud?',
  '今天有哪句话，你想再听一次？': 'What did you hear today that you’d like to hear again?',
  '如果能把一个瞬间装进口袋，你会选哪一秒？': 'If you could tuck one moment into your pocket, which would you choose?',
  '哪一首歌，适合现在的夜色？': 'What song suits the night right now?',
  '你会给今天这页日记取什么名字？': 'What title would you give today’s diary entry?',
  '哪件小事，小时候很盼望，现在终于做到了？': 'What little childhood wish have you finally made come true?',
  '如果给今晚的月亮取个名字，你会叫它什么？': 'What would you name tonight’s moon?',
  '最近你学会了什么没用却开心的本事？': 'What delightfully useless skill have you picked up lately?',
  '这一周，你最想谢谢自己什么？': 'What would you thank yourself for this week?',
  '给今天第一次来这里的人留一句话吧。': 'Leave a few words for someone visiting for the first time today.',
  '关灯之前，有什么事可以放心留到明天？': 'Before lights out, what can safely wait until tomorrow?',
  '如果能寄出一种气味，你想寄什么？': 'If you could mail someone a scent, what would you send?',
  '今天有没有人，悄悄帮了你一下？': 'Did anyone quietly lend you a hand today?',
  '这一刻最想带回家的风景是什么？': 'What view would you most like to take home right now?',
  '如果夜晚有颜色，今晚会是什么颜色？': 'If nights had colors, what color would tonight be?',
}
const here = (el) => el.isConnected && dialog.open && dialog.dataset.kind === 'porch'

function introduction(tab, topic) {
  if (tab === 'echo') return [
    t('再回来时，看看谁来过。', 'Come back to see who stopped by.'),
    t('便签、回信、星星和邻居的感谢，都会在这里留下一份回音。', 'Find notes, replies, stars and thanks from your neighbors here.'),
  ]
  if (tab === 'lamp') return [
    t('你走了，灯还亮着。', 'Your light stays on after you go.'),
    isSolo()
      ? t(
          '单人试住。每晚可以接一盏示例灯，留灯后会收到模拟感谢。',
          'Solo Preview. Pick up a sample light each night. Leave one to get a simulated thank-you.',
        )
      : t(
          '匿名留一句话，七天内只给一位接灯的住户。每晚可留一盏、接一盏。',
          'Leave an anonymous message for just one neighbor to find within seven days. Each night you can leave one light and pick up one.',
        ),
  ]
  return [
    t(topic, questions[topic] ?? topic),
    isSolo()
      ? t(
          '单人试住。可以听听示例投稿，自己的回答只保留在这一页。',
          'Solo Preview. Tune in to sample answers. Your answer stays on this page.',
        )
      : t(
          '今晚一问。每位住户可匿名回答一次，文字会随机展示给其他住户。',
          'Each resident can answer tonight’s question once, anonymously. Other residents see answers at random.',
        ),
  ]
}

export function openWindow(tab, app, date, drafts = {}) {
  const pages = {
    lamp: t('留一盏灯', 'Leave a Light On'),
    radio: t('午夜电台', 'Midnight Radio'),
    echo: t('昨夜回音', 'Last Night’s Echoes'),
    report: t('两点观察', '2 AM Recap'),
  }
  const tabs = t(pages, { lamp: 'Light', radio: 'Radio', echo: 'Echoes', report: 'Recap' })
  const me = app.get().me
  show(
    pages[tab],
    `<div id="porch-tabs" role="group" aria-label="${t('屋顶夜话', 'Rooftop')}">
    ${Object.entries(tabs)
      .map(([key, title]) => `<button data-page="${key}" aria-label="${pages[key]}" aria-pressed="${key === tab}">${title}</button>`)
      .join('')}
    </div><div id="porch-view"><p class="small">${t('正在打开…', 'Opening…')}</p></div>`,
    'porch',
  )
  const holder = $('#porch-view')
  const change = (key) => openWindow(key, app, null, drafts)
  for (const btn of document.querySelectorAll('#porch-tabs button'))
    btn.onclick = () => change(btn.dataset.page)

  async function load() {
    if (tab === 'report') return observation(holder, app, date, change)
    if (app.get().restricted) {
      holder.textContent = t('互动已暂停。两点观察仍然可以查看。', 'Interactions are paused. You can still view the 2 AM Recap.')
      return
    }
    const data = await api('porch' + (me ? '?expectedId=' + me : ''))
    if (here(holder)) paint(data)
  }
  load().catch((e) => {
    if (!here(holder)) return
    holder.innerHTML = `<p></p><div class="actions"><button id="porch-retry">${t('重新加载', 'Try again')}</button></div>`
    holder.querySelector('p').textContent = e.message || t('暂时打不开。', 'Couldn’t open this just now.')
    $('#porch-retry').onclick = () => change(tab)
  })

  function paint(data) {
    const { night, mine } = data
    const myPost = mine[tab],
      received = data[tab]
    const lamp = tab === 'lamp'
    const draftKey = [me, night, tab].join('-')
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
            notify(
              lamp
                ? t('暂时没有可接的灯。你可以先留一盏。', 'No lights to pick up yet. Leave one for someone else?')
                : t('还没人投稿，来做第一位吧。', 'No answers yet. Be the first!'),
            )
          else if (path === 'pick' && received?.id === result[tab]?.id)
            notify(t('暂时只有这一段，晚点再听吧。', 'That’s the only one so far. Tune in again later.'))
          else if (path === 'post' && isSolo())
            notify(
              lamp
                ? t('已模拟留灯，试试打开昨夜回音。', 'Demo light left. Open Last Night’s Echoes.')
                : t('已模拟投稿，试试打开昨夜回音。', 'Demo answer posted. Open Last Night’s Echoes.'),
            )
          else if (path === 'post')
            notify(
              lamp
                ? t('灯留好了，等一位路过的人。', 'Your light is waiting for someone to pass by.')
                : t('已经播出，谢谢你的声音。', 'You’re on the air. Thanks for sharing.'),
            )
          else if (path === 'thank')
            notify(isSolo() ? t('已模拟送出感谢。', 'Demo thanks sent.') : t('这声谢谢，已经送到。', 'Your thanks have arrived.'))
          if (path === 'read') app.refresh()
        } finally {
          controls.forEach((el, i) => (el.disabled = restore[i]))
        }
      })
    if (tab === 'echo' && me) return echoes(inner, data, post, app, change)
    inner.innerHTML = `<h3 class="porch-title"></h3><p class="small porch-help"></p>`
    const [heading, help] = introduction(tab, data.topic)
    inner.querySelector('h3').textContent = heading
    inner.querySelector('p').textContent = help
    if (!me) {
      inner.insertAdjacentHTML(
        'beforeend',
        `<div class="actions">${action('porch-move', 'house', t('点亮房间', 'Light Up My Room'), 'gold')}</div>`,
      )
      $('#porch-move').onclick = () => app.enroll(() => change(tab))
      return
    }
    if (received) {
      const from = lamp ? t('有人为你留了一盏灯', 'Someone left you a light') : t('一位夜猫的回答', 'A night owl’s answer')
      inner.insertAdjacentHTML(
        'beforeend',
        `<div class="dispatch"><div class="field small"><span>${from}</span></div><blockquote></blockquote></div>`,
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
        lamp ? t('接一盏灯', 'Pick Up a Light') : received ? t('换一段', 'Next') : t('随机收听', 'Tune In'),
      )
    if (received)
      buttons.insertAdjacentHTML(
        'beforeend',
        received.thanked
          ? `<span class="thanked">${isSolo() ? t('已模拟感谢', 'Demo thanks sent') : t('已送出感谢', 'Thanks sent')}</span>`
          : action('porch-thank', 'star', t('说声谢谢', 'Say Thanks'), 'gold'),
      )
    if ($('#porch-pick')) $('#porch-pick').onclick = (e) => post(e.currentTarget, 'pick')
    if ($('#porch-thank'))
      $('#porch-thank').onclick = (e) => post(e.currentTarget, 'thank', { id: received.id })
    if (myPost) {
      inner.insertAdjacentHTML(
        'beforeend',
        `<div class="my-line"><small>${lamp ? t('我留下的灯', 'The light I left') : t('我在电台说', 'My answer on air')}</small><p></p></div>`,
      )
      inner.querySelector('.my-line p').textContent = myPost.text
    } else {
      const hint = lamp ? t('写给下一位路过的人', 'For the next visitor') : t('今晚的回答', 'Your answer tonight')
      const placeholder = lamp
        ? t('如果你也刚下班，记得吃点热的。', 'If you just got off work too, have something warm to eat.')
        : t('这一刻，我想说……', 'Right now, I want to say…')
      const submit = lamp
        ? t('把灯留下', 'Leave a Light')
        : isSolo() ? t('模拟投稿', 'Try Posting') : t('匿名投稿', 'Post Anonymously')
      inner.insertAdjacentHTML(
        'beforeend',
        `<form class="letter-form" id="porch-post">
       <label>${hint}<textarea rows="2" required maxlength="160" placeholder="${placeholder}"></textarea></label>
       <div class="field"><small class="remaining"></small><button class="gold" type="submit">${submit}</button></div></form>`,
      )
      const input = $('#porch-post textarea')
      input.value = drafts[draftKey] || ''
      input.oninput = () => {
        drafts[draftKey] = input.value
        const size = [...input.value.trim()].length
        inner.querySelector('.remaining').textContent = size + ' / 80'
        input.setCustomValidity(size > 80 ? t('最多 80 字', 'Up to 80 characters') : '')
      }
      input.oninput()
      $('#porch-post').onsubmit = (e) => {
        e.preventDefault()
        if (!input.value.trim()) return notify(t('写一句想说的话吧。', 'Write a few words first.'))
        post(e.currentTarget.querySelector('button'), 'post', { text: input.value.trim() })
      }
    }
    const storage = isSolo()
      ? t('试住内容仅在本页模拟，刷新重置。', 'This preview runs on this page only and resets on refresh.')
      : t('服务器明文保存，请勿留下个人信息。', 'The server stores messages as plain text. Leave out personal information.')
    const reset = t('北京时间 06:00 换夜。收到的文字当晚可看。', 'Nights reset at 6 AM Beijing time. Messages you receive are available until then. ')
    inner.insertAdjacentHTML('beforeend', `<p class="small porch-help">${reset}${storage}</p>`)
  }
}

function echoes(inner, data, post, app, change) {
  const labels = {
    lamp: t('有人接到了你的灯，说了声谢谢', 'Someone picked up your light and sent thanks'),
    radio: t('有人喜欢你在电台说的话', 'Someone liked your answer on the radio'),
    note: t('窗台多了一张便签', 'A new note on your windowsill'),
    bottle: t('一只漂流瓶到了', 'A bottle washed ashore'),
    reply: t('你寄出的信有了回音', 'Someone replied to your letter'),
    star: t('有人送了你一颗星', 'Someone sent you a star'),
  }
  const ids = data.echoes.filter((e) => !e.read).map((e) => e.id)
  const heading = data.unread
    ? t(data.unread + ' 条新回音', data.unread === 1 ? '1 new echo' : data.unread + ' new echoes')
    : t('昨夜的窗边', 'By the window last night')
  const order = isSolo()
    ? t('以下是模拟回音，未读优先。', 'Sample echoes, unread first. ')
    : t('按北京时间显示，未读优先。', 'Beijing time, unread first. ')
  const help = data.echoes.length
    ? order + t('标为已读不会拆开漂流瓶。', 'Marking echoes as read won’t open your bottles.')
    : t('还没有人留下回音。试试为下一位住户留一盏灯。', 'No echoes yet. Try leaving a light for the next neighbor.')
  inner.innerHTML = `<div class="field"><h3 class="porch-title">${heading}</h3>
    ${ids.length ? `<button class="link" id="read-echoes">${t('本页已读', 'Mark page as read')}</button>` : ''}</div>
    <p class="small porch-help">${help}</p>`
  if (ids.length) $('#read-echoes').onclick = (e) => post(e.currentTarget, 'read', { ids })
  if (!data.echoes.length) {
    inner.insertAdjacentHTML(
      'beforeend',
      `<div class="actions">${action('leave-one', 'lantern', t('留一盏灯', 'Leave a Light On'), 'gold')}</div>`,
    )
    $('#leave-one').onclick = () => change('lamp')
  }
  const sample = isSolo() ? t('示例 · ', 'Demo · ') : ''
  const clock = isEnglish() && new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  })
  for (const e of data.echoes) {
    const row = document.createElement('button')
    row.className = 'echo-line'
    const time = clock
      ? clock.format(e.createdAt)
      : new Date(e.createdAt + 8 * 3600000).toISOString().slice(5, 16).replace('T', ' ')
    row.innerHTML = `<span>${sample}${labels[e.kind]}</span><small>${e.read ? '' : t('未读 · ', 'Unread · ')}${time}</small>`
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
      <h3 class="porch-title">${t('等第一张两点观察', 'Waiting for the first 2 AM Recap')}</h3>
      <p>${t('每天北京时间凌晨两点，数一数公寓里还亮着多少盏灯。现在可以先看看谁和你心情相同。', 'Every night at 2 AM Beijing time, we count how many windows are still lit. For now, see who shares your mood.')}</p>
      <div class="actions">${action('see-moods', 'town', t('今夜同频', 'In Sync Tonight'), 'gold')}</div>`
    drawPorch(holder.querySelector('canvas'), 'lamp')
    $('#see-moods').onclick = () => app.openDiary('moods')
    return
  }
  const { drawObservation, observationDescription } = await import('./observation-art.js')
  await document.fonts?.load('16px Pixel', t('夜猫公寓', 'Two AM')).catch(() => {})
  const canvas = drawObservation(document.createElement('canvas'), report)
  const blob = await new Promise((done) => canvas.toBlob(done))
  if (!blob) throw new Error(t('图片生成失败，请重试。', 'Couldn’t create the image. Please try again.'))
  if (!here(holder)) return
  const url = URL.createObjectURL(blob)
  const image = new Image()
  image.alt = observationDescription(report)
  image.src = url
  image.id = 'observation'
  holder.replaceChildren(image)
  const cleanup = new MutationObserver(() => {
    if (image.isConnected) return
    URL.revokeObjectURL(url)
    cleanup.disconnect()
  })
  cleanup.observe(dialog, { childList: true, subtree: true })
  const scope = isSolo()
    ? t('这张图使用独立的虚构样本。未统计本页的房间和心情。', 'This demo uses fictional data. It excludes the rooms and moods on this page.')
    : t('只统计本公寓亮灯的真实住户。样本少于十份时不展示心情分类。', 'Only residents with lights on in this building count. Mood details appear when at least ten people share theirs.')
  holder.insertAdjacentHTML(
    'beforeend',
    `<div class="actions">
    ${action('save-observation', 'save', t('保存图片', 'Save Image'), 'gold')}
    ${action('copy-observation', 'link', t('复制链接', 'Copy Link'))}
    </div><p class="small porch-help">${scope}${t('也可以长按上图保存。', ' You can also press and hold the image to save it.')}</p>`,
  )
  const filename = (isSolo() ? 'demo-night-' : 'night-') + report.date + '.png'
  const link = location.origin + location.pathname + '?from=report&date=' + report.date
  $('#copy-observation').onclick = async () => {
    try {
      await navigator.clipboard.writeText(link)
      app.shared()
      notify(t('已复制这一天的观察链接', 'Copied the link to this recap.'))
    } catch {
      if (!here(holder)) return
      const input = holder.querySelector('input') || document.createElement('input')
      input.readOnly = true
      input.setAttribute('aria-label', t('观察链接', 'Recap link'))
      input.value = link
      holder.append(input)
      input.select()
      notify(t('请手动复制选中的链接', 'Please copy the selected link.'))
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
      title: t('凌晨两点，还有谁没睡？', 'Who’s still awake?'),
    }
    if (navigator.canShare(payload)) {
      const native = document.createElement('button')
      native.textContent = t('分享图片', 'Share Image')
      native.className = 'link'
      native.onclick = () =>
        run(native, async () => {
          try {
            await navigator.share(payload)
            app.shared()
          } catch (e) {
            if (e.name !== 'AbortError') notify(t('请长按图片保存后分享。', 'Press and hold the image to save it, then share.'))
          }
        })
      holder.append(native)
    }
  }
  if (date) {
    const latest = document.createElement('button')
    latest.className = 'link'
    latest.textContent = t('看最近一期', 'View latest recap')
    latest.onclick = () => change('report')
    holder.append(latest)
  }
}
