const memory = new Map()
import { build, number, activities } from './house.js'
import { drawRoom } from './room-art.js'
import { icon, setIcons } from './icons.js'
import { edit } from './editor.js'
import { current, play, songs } from './music.js'
import { $, show, api, dialog, body, notify, run, action } from './common.js'
import { mailbox, conduct, blockList } from './letters.js'
import { collection, updateSky, weatherFor, weatherPanel } from './night.js'
import { rewards } from './rewards.js'
import { initLanguage, isSolo, locale, t } from './i18n.js'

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
  asleep = memory.get('twoam-sleep') === '1'
  readThrough = Number(memory.get('twoam-inbox')) || 0
} catch {}
const find = (id) => state?.rooms.find((r) => r.id === id)
const mine = () => find(state?.me)
// One draft per neighbor, confined to this page and never included in the room profile.
const noteDrafts = new Map()
function updateLanguage() {
  document.title = (isSolo() ? t('单人试住 · ', 'Solo Preview · ') : '') +
    t('凌晨两点，还有谁没睡？ · 夜猫公寓', 'Two AM · Who’s still awake?')
  $('meta[name=description]').content = t(
    '住进一栋会亮灯的像素公寓。听一首歌，留一张便签，和还没睡的人说声晚安。',
    'Move into a pixel apartment, play a song and leave a goodnight note for someone who’s still awake.',
  )
  $('.clock').title = t('本地时间', 'Local time')
  for (const [selector, label] of [
    ['#weather', t('窗外天气', 'Weather')],
    ['#radio', t('夜间电台', 'Night Radio')],
    ['#about', t('入住指南', 'Move-in Guide')],
    ['.rooftop', t('屋顶夜话', 'Rooftop')],
    ['#close', t('关闭', 'Close')],
    ['#rooms', t('公寓房间', 'Apartments')],
    ['nav', t('公寓操作', 'Apartment actions')],
  ]) {
    const el = $(selector)
    if (el.title) el.title = label
    el.setAttribute('aria-label', label)
  }
  updateRadio()
  notify('')
  if (state) display()
  if (!$('#retry').hidden) disconnected()
}
function disconnected() {
  $('#stats').textContent = state
    ? t('连接中断 · 画面暂未更新', 'Disconnected · Showing the last update')
    : t('等待重新连接', 'Waiting to reconnect')
}
function ready() {
  if (!state) notify(t('正在连接公寓，请稍后再试', 'Connecting. Please try again in a moment.'))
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
  if (location.search) history.replaceState(null, '', location.pathname + location.hash)
}

function pulse(online, keepalive = false) {
  lastPulse = Date.now()
  return api('presence', { tabId, online }, { keepalive })
}
function changeBadge(count) {
  state.bottles = count
  $('#unread').hidden = !count
  $('#unread').textContent = count > 99 ? '99+' : String(count)
  $('#sea').setAttribute('aria-label', count ? t(`漂流瓶，${count}封未读`, `Bottles, ${count} unread`) : t('漂流瓶', 'Bottles'))
}
function openSea() {
  if (!ready()) return
  mailbox(state, () => startEditor(undefined, undefined, true), refresh, changeBadge)
}
async function openPorch(section = 'lamp', date) {
  if (!ready()) return
  show(t('屋顶夜话', 'Rooftop'), `<p class="small" id="opening">${t('正在打开…', 'Opening…')}</p>`, 'porch')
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
    pending.textContent = t('暂时打不开屋顶夜话。', 'The rooftop is unavailable right now.')
    pending.insertAdjacentHTML('afterend', action('retry-porch', 'window', t('再试一次', 'Try Again')))
    $('#retry-porch').onclick = () => openPorch(section, date)
  }
}
$('#porch').onclick = () => openPorch(state?.echoes ? 'echo' : 'lamp')
// Keep the diary bundle off the critical path. A slow import must never
// reopen a dialog the visitor has since closed or replaced.
async function openDiary(section) {
  if (!ready()) return
  show(
    { moods: t('深夜情绪地图', 'Mood Map'), portrait: t('我的夜猫报告', 'Night Owl Report'), future: t('寄给未来的我', 'Future Letters') }[section],
    `<p class="small" id="opening">${t('正在打开…', 'Opening…')}</p>`,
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
      pending.textContent = t('网络有点慢，暂时打不开。', 'Slow connection. Try again in a moment.')
      pending.insertAdjacentHTML('afterend', action('try-diary', 'window', t('再试一次', 'Try Again')))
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
  const status = state.me ? t('已入住体验房', 'Moved in') : t('邻居均为模拟', 'Demo neighbors')
  $('#stats').innerHTML = `<span class="bulb">${icon('light')}</span><span>${status}</span><i class="dot"></i><span>${state.rooms.filter(r => r.demo).length}${t(' 间示例房', ' demo rooms')}</span>`
  $('#home-label').textContent = own ? t('我的房间', 'My Room') : t('点亮房间', 'Light Up My Room')
  $('#home').classList.toggle('unread', state.inbox > readThrough || state.due > 0)
  $('#due').textContent = state.due ? String(state.due) : ''
  $('#due').hidden = !state.due
  $('#porch-label').textContent = state.echoes
    ? t('昨夜回音', "Last Night's Echoes")
    : t('留一盏灯', 'Leave a Light On')
  $('#echo-count').hidden = !state.echoes
  $('#echo-count').textContent = state.echoes ? String(Math.min(99, state.echoes)) : ''
  $('#future').setAttribute('aria-label', state.due ? t(`未来信，${state.due} 封可拆`, `Future Letters, ${state.due} ready to open`) : t('未来信', 'Future Letters'))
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
      notify(t('一只漂流瓶靠岸了，去看看吧', 'A bottle just washed ashore.'))
    } else if (previous && mine()?.knocks > previous.knocks) {
      notify(t('咚咚，有人敲了你的窗！', 'Knock knock! Someone’s at your window.'))
      if (visiting() && target === state.me) bump()
    } else if (previous && state.inbox > oldInbox && state.inbox > readThrough) {
      notify(t('你的窗边多了一张便签', 'There’s a new note on your window.'))
    }
    if (first) {
      first = false
      const param = landing.get('room')
      if (source === 'report') openPorch('report', landing.get('date'))
      else if (param) {
        if (find(Number(param))) visit(Number(param))
        else notify(t('这扇窗还不存在', 'That room doesn’t exist yet.'))
      }
    }
    if (visiting() && $('#notes')?.dataset.history !== '1') readNotes(target, true)
  } catch {
    if (order === version) {
      $('#retry').hidden = false
      disconnected()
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
window.addEventListener('solo-storage', (e) => {
  if (e.key !== 'twoam-sleep') return
  asleep = e.newValue === '1'
  if (mine())
    pulse(!asleep && !document.hidden)
      .then(refresh)
      .catch(() => {})
})
initLanguage(() => { updateLanguage(); updateDay(); if (state) refresh() })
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
            memory.set('twoam-sleep', '0')
          } catch {}
        }
        await refresh()
        if (state.me !== id || !$('#retry').hidden)
          throw new Error(t('请检查当前试住状态', 'Check your preview session.'))
        if (!dialog.open || !form.isConnected) return
        $('#room-' + id)?.scrollIntoView({ block: 'center' })
        if (typeof writeAfter === 'function') writeAfter()
        else if (typeof writeAfter === 'string') openDiary(writeAfter)
        else if (writeAfter) openSea()
        else {
          visit(id)
          notify(room ? t('房间已经布置好', 'Room updated.') : t(`欢迎入住 ${number(id)} 室`, `Welcome to Room ${number(id)}`))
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
  const candidates = state.rooms.filter((r) => r.id !== state.me && r.lit && (!visiting() || r.id !== target))
  const live = candidates.filter(r => !r.demo)
  const options = live.length ? live : candidates
  if (options.length) visit(options[Math.floor(Math.random() * options.length)].id)
  else notify(t('暂时没有其他亮着的窗', 'No other windows are lit right now.'))
}
$('#random').onclick = wander

async function listen(song) {
  try {
    await play(song)
  } catch {
    notify(t('浏览器暂时无法播放音乐', 'This browser couldn’t play the music.'))
  }
  updateRadio()
  if (visiting() && find(target)) updateRoom(find(target))
  for (const button of document.querySelectorAll('#player button'))
    button.setAttribute('aria-pressed', Number(button.value) === current)
}
function updateRadio() {
  $('#radio').classList.toggle('on', !!current)
  $('.station').textContent = current ? songs()[current] : t('夜间电台', 'Night Radio')
  $('#radio').setAttribute('aria-label', current
    ? t('夜间电台，正在播放', 'Night Radio, now playing ') + songs()[current]
    : t('夜间电台', 'Night Radio'))
}

$('#radio').onclick = () => {
  show(
    t('夜间电台', 'Night Radio'),
    `<p class="small">${t('选一首曲子陪你逛楼。关掉这个面板，音乐会继续播放。', 'Pick a song for your visit. It’ll keep playing when you close this panel.')}</p>
    <div id="player">${songs().map((s, i) => `<button value="${i}" aria-pressed="${i === current}">${icon(i ? 'note' : 'close')}${i ? s : t('停止播放', 'Stop')}</button>`).join('')}</div>
    <div class="actions">${action('tune-in', 'sound', t('午夜电台 · 今晚的话题', 'Midnight Radio · Tonight’s Question'))}</div>`,
    'radio',
  )
  for (const button of document.querySelectorAll('#player button'))
    button.onclick = () => listen(Number(button.value))
  $('#tune-in').onclick = () => openPorch('radio')
}
function guide() { return t("<p>欢迎来试住。这里有 18 间样板房和两位虚构邻居，所有回音都是模拟。刷新或离开页面后，试住记录会消失。</p>\n<p><strong>屋顶夜话</strong><br>点「留一盏灯」或「昨夜回音」，接一盏示例灯，换一段电台故事，看看模拟的两点观察。自己留灯或投稿也会收到示例感谢。</p>\n<p><strong>先点亮房间</strong><br>收到第一封信后，试试给对方回信，再打开「夜猫报告」保存图片。</p>\n<p><strong>试试穿越时间</strong><br>写一封 7 天后的信，回到楼顶选择「过七天」，就可以拆信，也能看见窗台的新礼物。</p>\n<p>试住内容仅在当前页面模拟。请勿输入敏感信息。举报只会在本页隐藏示例内容。正式多人版需另行部署。</p>", "<p>Welcome to Solo Preview. Explore 18 sample rooms and meet two fictional neighbors. All responses are simulated. Refreshing or leaving resets the preview.</p>\n<p><strong>Rooftop</strong><br>Open Leave a Light On or Last Night’s Echoes to pick up a light, tune in to Midnight Radio or see a sample 2 AM Recap. Leave a light or post a story to get a simulated thank-you.</p>\n<p><strong>Light up a room</strong><br>Reply to your first bottle, then save your Night Owl Report.</p>\n<p><strong>Time travel</strong><br>Write a letter to yourself seven days from now. Choose “Skip a week” at the top to open it and find new gifts.</p>\n<p>Everything is simulated on this page. Avoid private information. Reports only hide sample content locally. Multiplayer requires a separate server.</p>") }
$('#about').onclick = () => {
  show(
    t('入住指南', 'Move-in Guide'),
    guide() +
    `<div class="actions">${action('blocks', 'window', t('屏蔽名单', 'Blocked Users'))}${action('explore', 'dice', t('去串门', 'Visit a Neighbor'), 'gold')}</div>`,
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
  $('#title').textContent = t(`${number(id)} 室`, `Room ${number(id)}`) + ' · ' + name
  $('#status').textContent =
    (room.demo ? t('示例房间 · ', 'Sample room · ') : mine ? t('我的房间 · ', 'My Room · ') : '') +
    (lit ? t('正在', '') + activities()[activity] : t('已熄灯', 'Lights out'))
  $('#message').textContent = message || t('窗边没有留话。', 'Nothing left by the window.')
  $('#knocks').textContent = t(`收到 ${knocks} 次敲窗`, `${knocks} ${knocks === 1 ? 'knock' : 'knocks'}`)
  drawRoom($('#scene').getContext('2d'), { ...room, weather: weatherFor(state) }, 0)
  if (mine) {
    const days = state.growth?.days || 0
    const next = rewards.find((r) => days < r.day)
    $('#growth-status').textContent = next
      ? t(`第 ${days} 天 · 再来 ${next.day - days} 天得${next.name}`, `Day ${days} · ${next.name} on day ${next.day}`)
      : t('全部解锁', 'All gifts unlocked')
    $('#restricted').hidden = !state.restricted
    $('#my-future').textContent = state.due ? t('可拆信 · ', 'Ready · ') + state.due : t('未来信', 'Future Letters')
  }
  if (mine) $('#light').innerHTML = icon('light') + (asleep ? t('开灯', 'Lights On') : t('关灯', 'Lights Off'))
  $('#listen').hidden = !music
  $('#listen').innerHTML = icon('note') + (current === music ? t('停止播放', 'Stop') : songs()[music])
}
function invite(id) {
  const scroll = dialog.scrollTop
  function back() {
    if (!find(id)) {
      if (mine()) visit(state.me)
      else if (dialog.open) dialog.close()
      notify(t('这扇窗暂时无法访问', 'This room is unavailable right now.'))
      return
    }
    visit(id)
    dialog.scrollTop = scroll
  }
  show(
    t('先给自己留一扇窗吧', 'A Window of Your Own'),
    `<p>${t('点亮属于你的房间，就可以敲响邻居的窗，留下想说的话，认识今晚还没睡的人。', 'Light up your room to knock on windows, leave notes and meet neighbors who are still awake.')}</p>
    <div class="actions">${action('join-room', 'house', t('点亮我的房间', 'Light Up My Room'), 'gold')}<button id="keep-visiting" type="button">${t('再逛逛', 'Keep Exploring')}</button></div>`,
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
      if ((error.cause ?? error.message) !== '请先点亮自己的房间') throw error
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
    `<canvas id="scene" class="banner" width="160" height="104" aria-label="${t('像素房间', 'Pixel room')}"></canvas>
    <div class="field small"><span class="status" id="status"></span><span id="knocks"></span></div>
    <p id="message" class="quote"></p>
    ${own ? `<p hidden id="restricted" class="small">${t('房间已被管理员隐藏，互动暂停。', 'A moderator has hidden this room. Interactions are paused.')}</p><button id="growth"><span>${t('窗台收藏', 'Windowsill Gifts')}</span><span id="growth-status"></span></button>` : ''}
    <div class="actions">${own ? action('edit', 'house', t('布置房间', 'Decorate'), 'gold') + action('light', 'light', t('关灯', 'Lights Off')) : action('knock', 'window', t('敲敲窗', 'Knock'), 'gold') + action('next', 'dice', t('下一间', 'Next Room'))}
      ${action('listen', 'note', t('播放', 'Play'))}</div>
    <div class="actions">${action('share', 'link', t('复制房间链接', 'Copy Room Link')) + action('card', 'photo', t('房间明信片', 'Room Postcard'))}</div>
    ${own ? '<div class="actions personal">' + action('my-portrait', 'star', t('夜猫报告', 'Night Owl Report')) + action('my-future', 'mail', t('未来信', 'Future Letters')) + '</div>' : ''}
    <div id="note-heading" class="field"><h3>${t('窗边便签', 'Window Notes')}</h3></div>
    <form id="write"><input name="text" aria-label="${t('公开便签', 'Public note')}" placeholder="${t('留一张公开便签…', 'Leave a public note…')}" maxlength="80" required autocomplete="off"><button type="submit">${t('贴上', 'Post')}</button></form>
    <ul id="notes" tabindex="0" aria-label="${t('房间便签', 'Room notes')}"><li class="small">${t('正在看窗边…', 'Loading notes…')}</li></ul>`,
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
          memory.set('twoam-sleep', asleep ? '1' : '0')
        } catch {}
        await refresh()
        notify(asleep ? t('晚安，已关灯', 'Lights out. Good night!') : t('灯亮了', 'Lights on.'))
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
        notify(room.demo ? t('咚咚！这是示例房间', 'Knock knock! This is a sample room.') : t('咚咚，敲过窗了', 'Knock knock!'))
      })
    $('#next').onclick = wander
  }
  $('#listen').onclick = () => listen(current === find(id).music ? 0 : find(id).music)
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
      if (!text.trim()) return notify(t('先写点什么吧', 'Write something first.'))
      await api('notes', { id, text })
      if (noteDrafts.get(id) === text) noteDrafts.delete(id)
      if (!form.isConnected) return
      if (input.value === text) input.value = ''
      await readNotes(id)
      notify(t('便签已贴在窗边', 'Note posted.'))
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
        memory.set('twoam-inbox', String(readThrough))
      } catch {}
    }
    const signature = JSON.stringify(notes)
    if (silent && list.dataset.signature === signature) return
    list.dataset.signature = signature
    list.dataset.history = before ? '1' : '0'
    if (before) list.querySelector('.older')?.remove()
    else list.replaceChildren()
    if (!notes.length && !before) list.innerHTML = `<li class="small">${t('窗边还空着，留一句晚安吧。', 'No notes yet. Leave a goodnight message.')}</li>`
    for (const note of notes) {
      const item = document.createElement('li')
      const title = document.createElement('div')
      title.className = 'field small'
      title.textContent =
        note.name +
        ' · ' +
        new Date(note.createdAt).toLocaleString(locale(), {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      if (!note.own) title.append(conduct('note', note.id, () => visit(id), refresh))
      if (note.canDelete) {
        const button = document.createElement('button')
        button.className = 'plain'
        button.textContent = t('移除', 'Remove')
        button.onclick = () => {
          if (button.textContent === t('移除', 'Remove')) {
            button.textContent = t('确认移除', 'Confirm removal')
            setTimeout(() => (button.textContent = t('移除', 'Remove')), 3200)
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
      more.textContent = t('查看更早的便签', 'Older Notes')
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
    id ? t('房间明信片', 'Room Postcard') : t('全楼合影', 'Group Photo'),
    `
    ${
      id
        ? ''
        : `<div class="date"><button id="live" aria-pressed="true">${t('此刻', 'Now')}</button><input type="date" aria-label="${t('历史合影日期', 'Photo date')}" id="date"></div>
    <div class="field"><p class="small" id="hint"></p><button class="link" id="to-observation">${t('两点观察', '2 AM Recap')}</button></div>`
    }
    <div class="poster" tabindex="0" role="region" aria-label="${t('照片预览', 'Photo preview')}">${t('正在冲洗照片…', 'Developing photo…')}</div>
    <div class="actions" id="pages"></div>
    <div class="actions">${id ? action('back', 'window', t('回到房间', 'Back to Room')) : ''}${action('download', 'save', t('保存图片', 'Save Image'), 'gold')}</div>`,
    'album',
  )
  const holder = $('.poster'),
    download = $('#download')
  const live = { ...state, weather: weatherFor(state), capturedAt: Date.now() }
  let source = live,
    serial = 0
  async function draw(page = 0, date = '') {
    const requestId = ++serial
    download.disabled = true
    if (!id) $('#live').setAttribute('aria-pressed', !date)
    holder.textContent = t('正在冲洗照片…', 'Developing photo…')
    $('#pages').replaceChildren()
    try {
      source = date ? await api('snapshot?date=' + date) : live
      const { postcard, photoPages } = await import('./postcard.js')
      if (requestId !== serial || !holder.isConnected) return
      const canvas = await postcard(source, id, page)
      if (requestId !== serial || !holder.isConnected) return
      canvas.setAttribute('aria-label', id ? t('房间明信片', 'Room Postcard') : t('公寓合影', 'Group Photo'))
      holder.replaceChildren(canvas)
      holder.scrollTop = 0
      const total = photoPages(source.rooms).length
      if (!id && total > 1) {
        for (const i of [page - 1, page + 1])
          if (i >= 0 && i < total) {
            const btn = document.createElement('button')
            btn.textContent = (i < page ? t('上一张', 'Previous') : t('下一张', 'Next')) + ' ' + (i + 1) + ' / ' + total
            btn.onclick = () => draw(i, date)
            $('#pages').append(btn)
          }
      }
      download.disabled = false
      download.onclick = () =>
        canvas.toBlob((blob) => {
          if (!blob) return notify(t('图片生成失败，请再试一次', 'Couldn’t create the image. Please try again.'))
          const link = document.createElement('a')
          link.href = URL.createObjectURL(blob)
          link.download = `two-am-${id ? number(id) : date || 'now'}-${page + 1}.png`
          link.click()
          shared()
          setTimeout(() => URL.revokeObjectURL(link.href), 30000)
        }, 'image/png')
    } catch (e) {
      if (requestId === serial && holder.isConnected) holder.textContent = e.message
    }
  }
  if (id) $('#back').onclick = () => visit(id)
  else {
    $('#to-observation').onclick = () => openPorch('report', $('#date').value)
    const picker = $('#date')
    picker.max = state.snapshot || new Date(Date.now() + 28800000).toISOString().slice(0, 10)
    picker.disabled = !state.snapshot
    $('#hint').textContent =
      t('每天北京时间 02:00 留影。', 'Photos are taken daily at 2 AM Beijing time. ') +
      (state.snapshot
        ? t(`最近一次为 ${state.snapshot}，选择日期回看。`, `Latest photo · ${state.snapshot}. Pick a date to look back.`)
        : t('首张合影还没拍摄，先看看此刻吧。', 'No archived photos yet. Here’s a live view.'))
    picker.placeholder = 'YYYY-MM-DD'
    let selected = ''
    function select() {
      const date = picker.value.trim()
      if (date === selected) return
      if (date && !/^\d{4}-\d\d-\d\d$/.test(date)) {
        if (document.activeElement !== picker) notify(t('请按 YYYY-MM-DD 填写日期', 'Enter the date as YYYY-MM-DD.'))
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

import { advanceDay,dayOffset } from './solo-api.js'
function updateDay() {
  const day = dayOffset() + 1
  $('#solo-day').textContent = t('第 ' + day + ' 天', 'Day ' + day)
}
for (const [id,count] of [['#skip-one',1],['#skip-week',7]]){
 $(id).onclick=()=>run($(id),async()=>{
  if(!state)return
  for(let n=0;n<count;n++)advanceDay()
  updateDay()
  await refresh()
  notify(state.due ? t('未来信到了，去拆信吧', 'A future letter is ready to open.')
    : t('时间已快进 '+count+' 天', count === 1 ? 'Skipped a day.' : 'Skipped a week.'))
 })
}
