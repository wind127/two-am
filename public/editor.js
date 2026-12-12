import { activities } from './house.js'
import { drawRoom } from './room-art.js'
import { songs } from './music.js'
import { $, show, run } from './common.js'
import { rewards, canPlace } from './rewards.js'

const choices = {
  theme: ['灯光', '杏子黄', '薰衣草', '湖水蓝', '樱花粉', '薄荷绿', '星夜蓝'],
  layout: ['布局', '阁楼窗边', '帘下小屋', '落地夜景'],
  avatar: ['发型', '深色短发', '丸子头', '浅金卷发', '蓝黑长发'],
  activity: ['此刻', ...activities],
  pet: ['宠物', '暂无', '小猫', '小狗', '兔子'],
  decor: ['陈设', '绿植', '书架', '鱼缸', '唱片', ...rewards.map((item) => item.name)],
  music: ['音乐', ...songs],
}

export function edit(room, save, days = 0, selection) {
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
            const suffix = locked ? ' · 第' + rewards[i - 4].day + '天' : ''
            return `<option value="${i}" ${i === draft[key] ? 'selected' : ''} ${locked ? 'disabled' : ''}>${s}${suffix}</option>`
          })
          .join('') +
        '</select></label>'
    )
    .join('')
  show(
    room ? '布置我的房间' : '点亮一间房',
    `
    <form id="roomForm" autocomplete="off">
      <canvas class="banner" aria-label="房间亮灯预览" width="160" height="104"></canvas>
      <label class="field"><span>昵称</span><input name="name" required maxlength="12" placeholder="给邻居看的名字"></label>
      <label class="field"><span>心情</span><input name="message" maxlength="48" placeholder="今晚为什么还没睡？"></label>
      <div class="options">${inputs}<button type="button" id="reroll">换一套</button></div>
      <p class="small">昵称、心情和房间会公开并留在每日合影里。请保留这个浏览器的 Cookie，清除后无法找回房间。</p>
      <button class="gold" type="submit">${room ? '保存布置' : '入住并点灯'}</button>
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
