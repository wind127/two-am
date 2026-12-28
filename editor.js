import { activities } from './house.js'
import { drawRoom } from './room-art.js'
import { songs } from './music.js'
import { $, show, run } from './common.js'
import { rewards, canPlace } from './rewards.js'
import { isSolo, t } from './i18n.js'

function roomChoices() {
  return {
    theme: t(
      ['灯光', '杏子黄', '薰衣草', '湖水蓝', '樱花粉', '薄荷绿', '星夜蓝'],
      ['Light', 'Apricot', 'Lavender', 'Lake blue', 'Blossom', 'Mint', 'Midnight'],
    ),
    layout: t(['布局', '阁楼窗边', '帘下小屋', '落地夜景'], ['Layout', 'Loft', 'Curtains', 'City view']),
    avatar: t(
      ['发型', '深色短发', '丸子头', '浅金卷发', '蓝黑长发'],
      ['Hair', 'Short & dark', 'Bun', 'Blond curls', 'Blue-black'],
    ),
    activity: [t('此刻', 'Activity'), ...activities()],
    pet: t(['宠物', '暂无', '小猫', '小狗', '兔子'], ['Pet', 'None', 'Cat', 'Dog', 'Rabbit']),
    decor: [
      ...t(['陈设', '绿植', '书架', '鱼缸', '唱片'], ['Decor', 'Plant', 'Books', 'Fish tank', 'Vinyl']),
      ...rewards.map((item) => item.name),
    ],
    music: [t('音乐', 'Music'), ...songs()],
  }
}

export function edit(room, save, days = 0, selection) {
  const choices = roomChoices()
  const draft = room
    ? { ...room, lit: true }
    : { theme: 0, activity: 0, layout: 0, avatar: 0, pet: 1, decor: 1, music: 1, lit: true }
  if (selection !== undefined && canPlace(selection, days)) draft.decor = selection
  const inputs = Object.entries(choices)
    .map(
      ([key, [label, ...items]]) =>
        `<label class="field"><span>${label}</span><select name="${key}">` +
        items
          .map((s, i) => {
            const locked = key === 'decor' && !canPlace(i, days)
            const suffix = locked ? t(` · 第${rewards[i - 4].day}天`, ` · Day ${rewards[i - 4].day}`) : ''
            return `<option value="${i}" ${i === draft[key] ? 'selected' : ''} ${locked ? 'disabled' : ''}>${s}${suffix}</option>`
          })
          .join('') +
        '</select></label>'
    )
    .join('')
  show(
    room ? t('布置我的房间', 'Decorate My Room') : t('点亮一间房', 'Light Up My Room'),
    `
    <form id="roomForm" autocomplete="off">
      <canvas class="banner" aria-label="${t('房间亮灯预览', 'Room preview')}" width="160" height="104"></canvas>
      <label class="field"><span>${t('昵称', 'Nickname')}</span><input name="name" required maxlength="12" placeholder="${t('给邻居看的名字', 'Name your neighbors will see')}"></label>
      <label class="field"><span>${t('心情', 'Mood')}</span><input name="message" maxlength="48" placeholder="${t('今晚为什么还没睡？', 'What’s keeping you up tonight?')}"></label>
      <div class="options">${inputs}<button type="button" id="reroll">${t('换一套', 'Shuffle')}</button></div>
      <p class="small">${isSolo()
        ? t('这里是单人试住，昵称与心情只在此页面模拟。刷新后所有内容重置。', 'Solo Preview only. Your name and mood stay on this page and reset when you refresh.')
        : t('昵称、心情和房间会公开并留在每日合影里。请保留这个浏览器的 Cookie，清除后无法找回房间。', 'Your nickname, mood and room are public and appear in daily photos. Clearing this browser’s cookies will permanently remove your access to the room.')}</p>
      <button class="gold" type="submit">${room ? t('保存布置', 'Save Changes') : t('入住并点灯', 'Move In & Light Up')}</button>
    </form>`,
    'editor'
  )
  const form = $('#roomForm'),
    ctx = form.querySelector('canvas').getContext('2d')
  form.elements.name.value = room?.name || ''
  form.elements.message.value = room?.message || ''
  function preview() {
    for (const key of Object.keys(choices)) draft[key] = Number(form.elements[key].value)
    drawRoom(ctx, draft)
  }
  preview()
  form.onchange = preview
  $('#reroll').onclick = () => {
    for (const item of form.querySelectorAll('select')) {
      const allowed = [...item.options].filter((o) => !o.disabled)
      item.value = allowed[Math.floor(Math.random() * allowed.length)].value
    }
    preview()
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    preview()
    const data = { name: form.elements.name.value.trim(), message: form.elements.message.value.trim() }
    for (const key of Object.keys(choices)) data[key] = draft[key]
    run(form.querySelector('[type=submit]'), () => save(data))
  }
}
