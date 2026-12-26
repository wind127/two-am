import { build, number, activities } from './house.js'
import { drawRoom } from './room-art.js'
import { icon, setIcons } from './icons.js'
import { edit } from './editor.js'
import { current, play, songs } from './music.js'
import { $, show, api, dialog, body, notify, run, action } from './common.js'
import { mailbox, conduct, blockList } from './letters.js'
import { collection, updateSky, weatherFor, weatherPanel } from './night.js'
import { rewards } from './rewards.js'

setIcons(document)
const render = build(visit)
const tabId = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
const landing = new URLSearchParams(location.search)
const source = ['room', 'report'].find((name) => landing.get('from') === name)
let state,
  version = 0,
  lastPulse = 0,
  target,
  noteRequest = 0,
  first = true,
  saving = false
let readThrough = 0
let asleep = false
let needsVisit = true
try {
  asleep = localStorage.getItem('twoam-sleep') === '1'
  readThrough = Number(localStorage.getItem('twoam-inbox')) || 0
} catch {}
const find = (id) => state?.rooms.find((r) => r.id === id)
const mine = () => find(state?.me)
// One draft per neighbor, confined to this page and never included in the room profile.
const noteDrafts = new Map()
function ready() {
  if (!state) notify('正在连接公寓，请稍后再试')
  return !!state
}
const visiting = () => dialog.open && dialog.dataset.kind === 'room'
const top = () => window.scrollTo({ top: 0 })
function clock() {
  const now = new Date()
  $('#time').dateTime = now.toISOString()
  $('#time').textContent = now.toTimeString().slice(0, 5)
}
clock()
setInterval(clock, 5000)
$('#toTop').onclick = top
$('#brand').onclick = (e) => {
  e.preventDefault()
  top()
}
$('#close').onclick = () => dialog.close()
// Some mobile keyboards only shrink the visual viewport. Keep the focused
// field and the adjacent submit button above the keyboard and below the bar.
function revealField() {
  const field = document.activeElement
  if (!dialog.open || !field?.matches('#write input, #roomForm input')) return
  requestAnimationFrame(() => {
    if (field !== document.activeElement) return
    const view = window.visualViewport
    const top = Math.max(view?.offsetTop || 0, $('.bar').getBoundingClientRect().bottom)
    const bottom = Math.min(
      view ? view.offsetTop + view.height : innerHeight,
      dialog.getBoundingClientRect().bottom,
    )
    const rect = field.getBoundingClientRect()
    if (rect.top < top + 8 || rect.bottom > bottom - 8)
      dialog.scrollTop += (rect.top + rect.bottom - top - bottom) / 2
  })
}
window.addEventListener('resize', revealField)
window.visualViewport?.addEventListener('resize', revealField)
dialog.onclick = (e) => {
  const rect = dialog.getBoundingClientRect()
  if (
    e.target === dialog &&
    (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
  )
    dialog.close()
}
dialog.onclose = () => {
  if (dialog.open) return
  if (dialog.dataset.kind === 'join' && $('#keep-visiting')) {
    $('#keep-visiting').click()
    return
  }
  if (['diary', 'mail', 'porch'].includes(dialog.dataset.kind)) body.replaceChildren()
  notify('')
  if (location.search) history.replaceState(null, '', location.pathname)
}

function pulse(online, keepalive = false) {
  lastPulse = Date.now()
  return api('presence', { tabId, online }, { keepalive })
}
function changeBadge(count) {
  state.bottles = count
  $('#unread').hidden = !count
  $('#unread').textContent = count > 99 ? '99+' : String(count)
  $('#sea').setAttribute('aria-label', count ? '漂流瓶，' + count + '封未读' : '漂流瓶')
}
function openSea() {
  if (!ready()) return
  mailbox(state, () => startEditor(undefined, undefined, true), refresh, changeBadge)
}
async function openPorch(section = 'lamp', date) {
  if (!ready()) return
  show('屋顶夜话', '<p class="small" id="opening">正在打开…</p>', 'porch')
  const pending = $('#opening')
  try {
    const { openWindow } = await import('./porch.js')
    if (!pending.isConnected || !dialog.open) return
    openWindow(
      section,
      {
        get: () => state,
        shared,
        refresh,
        visit,
        openSea,
        openDiary,
        enroll: (after) => startEditor(undefined, undefined, after),
      },
      date,
    )
  } catch {
    if (!pending.isConnected || !dialog.open) return
    pending.textContent = '暂时打不开屋顶夜话。'
    pending.insertAdjacentHTML('afterend', action('retry-porch', 'window', '再试一次'))
    $('#retry-porch').onclick = () => openPorch(section, date)
  }
}
$('#porch').onclick = () => openPorch(state?.echoes ? 'echo' : 'lamp')
// Keep the diary bundle off the critical path. A slow import must never
// reopen a dialog the visitor has since closed or replaced.
async function openDiary(section) {
  if (!ready()) return
  show(
    { moods: '深夜情绪地图', portrait: '我的夜猫报告', future: '寄给未来的我' }[section],
    '<p class="small" id="opening">正在打开…</p>',
    'diary',
  )
  const pending = $('#opening')
  try {
    const { openPage } = await import('./diary.js')
    if (pending.isConnected && dialog.open)
      openPage(section, {
        get: () => state,
        visit,
        enroll: () => startEditor(undefined, undefined, section),
        shared,
        refresh,
        openPorch,
        weather: () => weatherFor(state),
      })
  } catch {
    if (pending.isConnected && dialog.open) {
      pending.textContent = '网络有点慢，暂时打不开。'
      pending.insertAdjacentHTML('afterend', action('try-diary', 'window', '再试一次'))
      $('#try-diary').onclick = () => openDiary(section)
    }
  }
}
for (const name of ['moods', 'portrait', 'future']) $('#' + name).onclick = () => openDiary(name)
$('#sea').onclick = openSea
$('#weather').onclick = () => {
  if (ready()) weatherPanel(state, display)
}
function shared() {
  if (mine()) api('event', { event: 'share' }, { keepalive: true }).catch(() => {})
}
function display() {
  const own = mine()
  const count = state.rooms.filter((r) => r.demo).length
  const status = count === state.rooms.length ? '等你第一个入住' : `<em>${state.online}</em> 位住户在线`
  $('#stats').innerHTML = `<span class="bulb">${icon('light')}</span><span>${status}</span>
    <i class="dot"></i><span>${count} 间示例房</span>`
  $('#home-label').textContent = own ? '我的房间' : '点亮房间'
  $('#home').classList.toggle('unread', state.inbox > readThrough || state.due > 0)
  $('#due').textContent = state.due ? String(state.due) : ''
  $('#due').hidden = !state.due
  $('#porch-label').textContent = state.echoes ? '昨夜回音' : '留一盏灯'
  $('#echo-count').hidden = !state.echoes
  $('#echo-count').textContent = state.echoes ? String(Math.min(99, state.echoes)) : ''
  $('#future').setAttribute('aria-label', state.due ? '未来信，' + state.due + ' 封可拆' : '未来信')
  changeBadge(state.bottles)
  updateSky(state)
  render(state, weatherFor(state))
  if (visiting()) {
    if (find(target)) updateRoom(find(target))
    else dialog.close()
  }
}
async function refresh() {
  const order = ++version
  try {
    const scene = state?.sceneKey
    const next = await api('state', null, scene ? { headers: { 'X-Scene-Key': scene } } : {})
    if (order !== version) return
    if (!next.rooms && scene && scene === next.sceneKey) next.rooms = state.rooms
    const previous = mine()
    const oldInbox = state?.inbox
    const oldMail = state?.bottles
    const invalidate = state && (state.me !== next.me || (!state.restricted && next.restricted))
    if (invalidate && previous) noteDrafts.clear()
    state = next
    // A second tab may have completed check-in while the prompt was open.
    if (dialog.open && dialog.dataset.kind === 'join' && !previous && mine()) {
      $('#keep-visiting').click()
    } else if (
      invalidate &&
      ['room', 'mail', 'conduct', 'blocks', 'growth', 'album', 'diary', 'porch'].includes(dialog.dataset.kind)
    ) {
      if (dialog.open) dialog.close()
      body.replaceChildren()
    }
    $('#retry').hidden = true
    // Record an anonymous visit without delaying the first visible rooms.
    if (needsVisit && !document.hidden) {
      needsVisit = false
      const entered = api('event', { event: 'visit', source }).catch(() => {
        needsVisit = true
      })
      if (mine()) {
        const event = await entered
        if (order !== version) return
        if (event) state.growth = event.growth
      }
    }
    if (mine() && (!previous || Date.now() - lastPulse >= 9000) && !asleep && !document.hidden) {
      await pulse(true)
      if (order !== version) return
      if (!mine().lit) return refresh()
    }
    display()
    if (dialog.open) $('#diary-live')?.dispatchEvent(new Event('sync'))
    if (dialog.open) $('#mailbody')?.dispatchEvent(new CustomEvent('sync', { detail: state.bottles }))
    if (previous && state.bottles > oldMail) {
      notify('一只漂流瓶靠岸了，去看看吧')
    } else if (previous && mine()?.knocks > previous.knocks) {
      notify('咚咚，有人敲了你的窗！')
      if (visiting() && target === state.me) bump()
    } else if (previous && state.inbox > oldInbox && state.inbox > readThrough) {
      notify('你的窗边多了一张便签')
    }
    if (first) {
      first = false
      const param = landing.get('room')
      if (source === 'report') openPorch('report', landing.get('date'))
      else if (param) {
        if (find(Number(param))) visit(Number(param))
        else notify('这扇窗还不存在')
      }
    }
    if (visiting() && $('#notes')?.dataset.history !== '1') readNotes(target, true)
  } catch {
    if (order === version) {
      $('#retry').hidden = false
      $('#stats').textContent = state ? '连接中断 · 画面暂未更新' : '等待重新连接'
    }
  }
}
let polling = false
async function poll() {
  if (polling || saving || document.hidden) return
  polling = true
  try {
    await refresh()
  } finally {
    polling = false
  }
}
setInterval(poll, 3200)
window.addEventListener('online', poll)
window.addEventListener('pageshow', (e) => {
  if (e.persisted) poll()
})
window.addEventListener('pagehide', () => {
  if (mine()) pulse(false, true).catch(() => {})
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (mine()) pulse(false, true).catch(() => {})
  } else {
    needsVisit = true
    lastPulse = 0
    poll()
  }
})
window.addEventListener('storage', (e) => {
  if (e.key !== 'twoam-sleep') return
  asleep = e.newValue === '1'
  if (mine())
    pulse(!asleep && !document.hidden)
      .then(refresh)
      .catch(() => {})
})
$('#retry button').onclick = refresh
refresh()

function startEditor(room, selection, writeAfter = false) {
  edit(
    room,
    async (profile) => {
      const form = $('#roomForm')
      saving = true
      try {
        const { id } = await api('room', {
          ...profile,
          tabId,
          source,
          expectedId: room?.id ?? null,
          before: room,
        })
        if (!room) {
          asleep = false
          try {
            localStorage.setItem('twoam-sleep', '0')
          } catch {}
        }
        await refresh()
        if (state.me !== id || !$('#retry').hidden)
          throw new Error('已提交，请刷新页面检查房间与 Cookie 设置')
        if (!dialog.open || !form.isConnected) return
        $('#room-' + id)?.scrollIntoView({ block: 'center' })
        if (typeof writeAfter === 'function') writeAfter()
        else if (typeof writeAfter === 'string') openDiary(writeAfter)
        else if (writeAfter) openSea()
        else {
          visit(id)
          notify(room ? '房间已经布置好' : '欢迎入住 ' + number(id) + ' 室')
        }
      } finally {
        saving = false
      }
    },
    state.growth?.days || 0,
    selection,
  )
}
$('#home').onclick = () => {
  if (!ready()) return
  if (mine()) visit(state.me)
  else startEditor()
}
function wander() {
  if (!ready()) return
  let options = state.rooms.filter((r) => r.id !== state.me && r.lit && (!visiting() || r.id !== target))
  const live = options.filter((r) => !r.demo)
  if (live.length) options = live
  if (options.length) visit(options[Math.floor(Math.random() * options.length)].id)
  else notify('暂时没有其他亮着的窗')
}
$('#random').onclick = wander

async function listen(song) {
  try {
    await play(song)
  } catch {
    notify('浏览器暂时无法播放音乐')
  }
  $('#radio').classList.toggle('on', !!current)
  $('.station').textContent = current ? songs[current] : '夜间电台'
  $('#radio').setAttribute('aria-label', current ? '夜间电台，正在播放' + songs[current] : '夜间电台')
  if (visiting() && find(target)) updateRoom(find(target))
  for (const button of document.querySelectorAll('#player button'))
    button.setAttribute('aria-pressed', Number(button.value) === current)
}

$('#radio').onclick = () => {
  show(
    '夜间电台',
    `<p class="small">选一首曲子陪你逛楼。关掉这个面板，音乐会继续播放。</p>
    <div id="player">${songs.map((s, i) => `<button value="${i}" aria-pressed="${i === current}">${icon(i ? 'note' : 'close')}${i ? s : '停止播放'}</button>`).join('')}</div>
    <div class="actions">${action('tune-in', 'sound', '午夜电台 · 今晚的话题')}</div>`,
    'radio',
  )
  for (const button of document.querySelectorAll('#player button'))
    button.onclick = () => listen(Number(button.value))
  $('#tune-in').onclick = () => openPorch('radio')
}
$('#about').onclick = () => {
  show(
    '入住指南',
    `<p>这里是夜猫公寓。点一扇窗，看看邻居还没睡的理由。</p>
    <p><strong>怎么点灯？</strong><br>选「点亮房间」，挑个发型，摆好家具，再留下今晚的心情。页面在前台时自动亮灯，离开或断线后约半分钟内熄灯。也可以自己关灯。</p>
    <p><strong>谁在楼里？</strong><br>楼下六层是虚构的示例房，不计入在线人数。可以先串门、看便签。点亮自己的房间后，就能敲窗、贴便签了。</p>
    <p><strong>关于合影</strong><br>每天北京时间凌晨两点留影。公开房间、昵称及心情会存档，便签和私信不进相册。</p>
    <p><strong>深夜漂流瓶</strong><br>入住后可匿名投信、回信、送星星。收到不舒服的内容，可举报或屏蔽。管理员可查看被举报的内容。</p>
    <p><strong>留一盏灯</strong><br>在楼顶留灯、收听午夜电台或看回音。每天早上六点换题。漂流瓶、留灯和电台文字在服务器明文保存，不要填写隐私。两点观察只保留亮灯数与足量的公开心情汇总。</p>
    <p><strong>屋顶夜话</strong><br>情绪地图由你主动公开，亮灯时别人可以从地图找到房间，北京时间午夜或服务重启时清空。夜猫报告只看自己的七日记录。未来信到期后用原浏览器拆封。</p>
    <p class="small">房间和便签公开可见，请别填写联系方式。身份由本浏览器 Cookie 保管，清除后无法恢复。房主或作者能移除便签。</p>
    <p class="small">公寓统计到访、入住、回应、互动和分享来源与时间，不收录文本或 IP。浏览器启用 GPC 或 DNT 时跳过统计，窗台收藏仍可成长。</p>
    <div class="actions">${action('blocks', 'window', '屏蔽名单')}${action('explore', 'dice', '去串门', 'gold')}</div>`,
    'help',
  )
  $('#explore').onclick = wander
  $('#blocks').onclick = () => blockList(refresh)
}
function bump() {
  const art = $('#scene')
  art.classList.remove('bump')
  void art.offsetWidth
  art.classList.add('bump')
}
function updateRoom(room) {
  const { id, name, lit, activity, message, knocks, music } = room
  const mine = id === state.me
  $('#title').textContent = number(id) + ' 室 · ' + name
  $('#status').textContent =
    (room.demo ? '示例房间 · ' : mine ? '我的房间 · ' : '') + (lit ? '正在' + activities[activity] : '已熄灯')
  $('#message').textContent = message || '窗边没有留话。'
  $('#knocks').textContent = '收到 ' + knocks + ' 次敲窗'
  drawRoom($('#scene').getContext('2d'), { ...room, weather: weatherFor(state) }, 0)
  if (mine) {
    const days = state.growth?.days || 0
    const next = rewards.find((r) => days < r.day)
    $('#growth-status').textContent = next
      ? `第 ${days} 天 · 再来 ${next.day - days} 天得${next.name}`
      : '全部解锁'
    $('#restricted').hidden = !state.restricted
    $('#my-future').textContent = state.due ? '可拆信 · ' + state.due : '未来信'
  }
  if (mine) $('#light').innerHTML = icon('light') + (asleep ? '开灯' : '关灯')
  $('#listen').hidden = !music
  $('#listen').innerHTML = icon('note') + (current === music ? '停止播放' : songs[music])
}
function invite(id) {
  const scroll = dialog.scrollTop
  function back() {
    if (!find(id)) {
      if (mine()) visit(state.me)
      else if (dialog.open) dialog.close()
      notify('这扇窗暂时无法访问')
      return
    }
    visit(id)
    dialog.scrollTop = scroll
  }
  show(
    '先给自己留一扇窗吧',
    `<p>点亮属于你的房间，就可以敲响邻居的窗，留下想说的话，认识今晚还没睡的人。</p>
    <div class="actions">${action('join-room', 'house', '点亮我的房间', 'gold')}<button id="keep-visiting" type="button">再逛逛</button></div>`,
    'join',
  )
  $('#keep-visiting').onclick = back
  $('#join-room').onclick = () => startEditor(undefined, undefined, back)
}
function interact(id, button, task) {
  if (!mine()) return invite(id)
  return run(button, async () => {
    try {
      await task()
    } catch (error) {
      // The cookie may have expired since the last state poll.
      if (error.message !== '请先点亮自己的房间') throw error
      if (button.isConnected && visiting()) invite(id)
    }
  })
}
function visit(id) {
  const room = find(id)
  if (!room) return
  target = id
  const own = id === state.me
  show(
    '',
    `<canvas id="scene" class="banner" width="160" height="104" aria-label="像素房间"></canvas>
    <div class="field small"><span class="status" id="status"></span><span id="knocks"></span></div>
    <p id="message" class="quote"></p>
    ${own ? '<p hidden id="restricted" class="small">房间已被管理员隐藏，互动暂停。</p><button id="growth"><span>窗台收藏</span><span id="growth-status"></span></button>' : ''}
    <div class="actions">${own ? action('edit', 'house', '布置房间', 'gold') + action('light', 'light', '关灯') : action('knock', 'window', '敲敲窗', 'gold') + action('next', 'dice', '下一间')}
      ${action('listen', 'note', '播放')}</div>
    <div class="actions">${action('share', 'link', '复制房间链接') + action('card', 'photo', '房间明信片')}</div>
    ${own ? '<div class="actions personal">' + action('my-portrait', 'star', '夜猫报告') + action('my-future', 'mail', '未来信') + '</div>' : ''}
    <div id="note-heading" class="field"><h3>窗边便签</h3></div>
    <form id="write"><input name="text" aria-label="公开便签" placeholder="留一张公开便签…" maxlength="80" required autocomplete="off"><button type="submit">贴上</button></form>
    <ul id="notes" tabindex="0" aria-label="房间便签"><li class="small">正在看窗边…</li></ul>`,
    'room',
  )
  updateRoom(room)
  if (own) {
    $('#my-portrait').onclick = () => openDiary('portrait')
    $('#my-future').onclick = () => openDiary('future')
    $('#growth').onclick = () =>
      collection(
        { ...find(id), weather: weatherFor(state) },
        state.growth?.days || 0,
        (decor) => startEditor(find(id), decor),
        () => visit(id),
      )
    $('#edit').onclick = () => startEditor(find(id))
    $('#light').onclick = (e) =>
      run(e.currentTarget, async () => {
        const sleeping = !asleep
        await pulse(!sleeping)
        asleep = sleeping
        try {
          localStorage.setItem('twoam-sleep', asleep ? '1' : '0')
        } catch {}
        await refresh()
        notify(asleep ? '晚安，已关灯' : '灯亮了')
      })
  } else {
    if (!room.demo) $('#note-heading').append(conduct('room', id, () => visit(id), refresh))
    $('#knock').onclick = (e) =>
      interact(id, e.currentTarget, async () => {
        const { knocks } = await api('knock', { id })
        if (!visiting() || target !== id) return
        find(id).knocks = knocks
        updateRoom(find(id))
        bump()
        notify(room.demo ? '咚咚！这是示例房间' : '咚咚，敲过窗了')
      })
    $('#next').onclick = wander
  }
  $('#listen').onclick = () => listen(current === find(id).music ? 0 : find(id).music)
  $('#share').onclick = async () => {
    const url = location.origin + location.pathname + '?room=' + id + (room.demo ? '' : '&from=room')
    try {
      await navigator.clipboard.writeText(url)
      shared()
      notify('房间链接已复制')
    } catch {
      if (!visiting() || target !== id) return
      let input = $('#fallback')
      if (!input) {
        input = document.createElement('input')
        input.id = 'fallback'
        input.readOnly = true
        input.setAttribute('aria-label', '房间链接')
        $('#share').parentNode.after(input)
      }
      input.value = url
      input.select()
      notify('请复制选中的链接')
    }
  }
  $('#card').onclick = () => album(id)
  const write = $('#write')
  write.noValidate = !mine()
  write.elements.text.value = noteDrafts.get(id) ?? ''
  write.oninput = () => {
    const text = write.elements.text.value
    if (text) noteDrafts.set(id, text)
    else noteDrafts.delete(id)
  }
  write.onsubmit = (e) => {
    e.preventDefault()
    const form = e.currentTarget
    const input = form.elements.text
    const text = input.value
    interact(id, form.querySelector('button'), async () => {
      if (!text.trim()) return notify('先写点什么吧')
      await api('notes', { id, text })
      if (noteDrafts.get(id) === text) noteDrafts.delete(id)
      if (!form.isConnected) return
      if (input.value === text) input.value = ''
      await readNotes(id)
      notify('便签已贴在窗边')
    })
  }
  readNotes(id)
}
async function readNotes(id, silent = false, before = null) {
  const list = $('#notes')
  if (!list || (silent && list.dataset.busy)) return
  const order = ++noteRequest
  list.dataset.busy = '1'
  try {
    const { notes } = await api('notes?id=' + id + (before ? '&before=' + before : ''))
    if (order !== noteRequest || !list.isConnected) return
    if (id === state.me && notes.some((n) => n.id === state.inbox)) {
      readThrough = Math.max(readThrough, state.inbox)
      $('#home').classList.remove('unread')
      try {
        localStorage.setItem('twoam-inbox', String(readThrough))
      } catch {}
    }
    const signature = JSON.stringify(notes)
    if (silent && list.dataset.signature === signature) return
    list.dataset.signature = signature
    list.dataset.history = before ? '1' : '0'
    if (before) list.querySelector('.older')?.remove()
    else list.replaceChildren()
    if (!notes.length && !before) list.innerHTML = '<li class="small">窗边还空着，留一句晚安吧。</li>'
    for (const note of notes) {
      const item = document.createElement('li')
      const title = document.createElement('div')
      title.className = 'field small'
      title.textContent =
        note.name +
        ' · ' +
        new Date(note.createdAt).toLocaleString('zh-CN', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      if (!note.own) title.append(conduct('note', note.id, () => visit(id), refresh))
      if (note.canDelete) {
        const button = document.createElement('button')
        button.className = 'plain'
        button.textContent = '移除'
        button.onclick = () => {
          if (button.textContent === '移除') {
            button.textContent = '确认移除'
            setTimeout(() => (button.textContent = '移除'), 3200)
          } else
            run(button, async () => {
              await api('notes/' + note.id, null, { method: 'DELETE' })
              if (list.isConnected) readNotes(id)
            })
        }
        title.append(button)
      }
      item.append(title, document.createTextNode(note.text))
      list.append(item)
    }
    if (notes.length === 50) {
      const more = document.createElement('button')
      more.className = 'link older'
      more.textContent = '查看更早的便签'
      more.onclick = () => readNotes(id, false, notes.at(-1).id)
      list.append(more)
    }
  } catch (e) {
    if (!silent && order === noteRequest && list.isConnected) {
      if (before) notify(e.message)
      else list.textContent = e.message
    }
  } finally {
    if (order === noteRequest) delete list.dataset.busy
  }
}

$('#photo').onclick = () => {
  if (ready()) album()
}
async function album(id = null) {
  show(
    id ? '房间明信片' : '全楼合影',
    `
    ${
      id
        ? ''
        : `<div class="date"><button id="live" aria-pressed="true">此刻</button><input type="date" aria-label="历史合影日期" id="date"></div>
    <div class="field"><p class="small" id="hint"></p><button class="link" id="to-observation">两点观察</button></div>`
    }
    <div class="poster" tabindex="0" role="region" aria-label="照片预览">正在冲洗照片…</div>
    <div class="actions" id="pages"></div>
    <div class="actions">${id ? action('back', 'window', '回到房间') : ''}${action('download', 'save', '保存图片', 'gold')}</div>`,
    'album',
  )
  const holder = $('.poster'),
    download = $('#download')
  const live = { ...state, weather: weatherFor(state), capturedAt: Date.now() }
  let source = live,
    serial = 0
  async function draw(page = 0, date = '') {
    const token = ++serial
    download.disabled = true
    if (!id) $('#live').setAttribute('aria-pressed', !date)
    holder.textContent = '正在冲洗照片…'
    $('#pages').replaceChildren()
    try {
      source = date ? await api('snapshot?date=' + date) : live
      const { postcard } = await import('./postcard.js')
      if (token !== serial || !holder.isConnected) return
      const canvas = await postcard(source, id, page)
      if (token !== serial || !holder.isConnected) return
      canvas.setAttribute('aria-label', id ? '房间明信片' : '公寓合影')
      holder.replaceChildren(canvas)
      holder.scrollTop = 0
      const total = Math.ceil(source.rooms.reduce((max, r) => Math.max(max, r.id), 0) / 60)
      if (!id && total > 1) {
        for (const i of [page - 1, page + 1])
          if (i >= 0 && i < total) {
            const btn = document.createElement('button')
            btn.textContent = (i < page ? '上一张' : '下一张') + ' ' + (i + 1) + ' / ' + total
            btn.onclick = () => draw(i, date)
            $('#pages').append(btn)
          }
      }
      download.disabled = false
      download.onclick = () =>
        canvas.toBlob((blob) => {
          if (!blob) return notify('图片生成失败，请再试一次')
          const link = document.createElement('a')
          link.href = URL.createObjectURL(blob)
          link.download = `two-am-${id ? number(id) : date || 'now'}-${page + 1}.png`
          link.click()
          shared()
          setTimeout(() => URL.revokeObjectURL(link.href), 30000)
        }, 'image/png')
    } catch (e) {
      if (token === serial && holder.isConnected) holder.textContent = e.message
    }
  }
  if (id) $('#back').onclick = () => visit(id)
  else {
    $('#to-observation').onclick = () => openPorch('report', $('#date').value)
    const picker = $('#date')
    picker.max = state.snapshot || new Date(Date.now() + 28800000).toISOString().slice(0, 10)
    picker.disabled = !state.snapshot
    $('#hint').textContent =
      '每天北京时间 02:00 留影。' +
      (state.snapshot
        ? '最近一次为 ' + state.snapshot + '，选择日期回看。'
        : '首张合影还没拍摄，先看看此刻吧。')
    picker.placeholder = 'YYYY-MM-DD'
    let selected = ''
    function select() {
      const date = picker.value.trim()
      if (date === selected) return
      if (date && !/^\d{4}-\d\d-\d\d$/.test(date)) {
        if (document.activeElement !== picker) notify('请按 YYYY-MM-DD 填写日期')
        return
      }
      selected = date
      draw(0, date)
    }
    picker.oninput = picker.onchange = select
    $('#live').onclick = () => {
      selected = ''
      picker.value = ''
      draw()
    }
  }
  draw()
}
