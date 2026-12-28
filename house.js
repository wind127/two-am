import { drawSky } from './sky.js'
import { drawRoof } from './roof.js'
import { drawRoom } from './room-art.js'
import { t, locale } from './i18n.js'

export const activities = () => t(
  ['赶工', '读书', '听歌', '画画', '发呆'],
  ['Working', 'Reading', 'Listening', 'Drawing', 'Daydreaming'],
)
export const number = (id) => Math.ceil(id / 3) * 100 + ((id - 1) % 3) + 1
const windows = new Map()
const visible = new Set()
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const observer = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) {
        visible.add(target)
        paint(target, target.room)
      } else visible.delete(target)
    }
  },
  { rootMargin: '50px' }
)
let tick = 0
function paint(el, room) {
  drawRoom(el.querySelector('canvas').getContext('2d'), room, (tick + room.id * 3) % 12)
}
setInterval(() => {
  if (document.hidden || reduce.matches || document.querySelector('dialog[open]')) return
  tick = (tick + 1) % 12
  for (const el of visible) if (el.room.lit) paint(el, el.room)
}, 340)

export function build(visit) {
  const sky = document.querySelector('#sky')
  function resize() {
    sky.width = Math.ceil(sky.clientWidth / 2)
    sky.height = Math.ceil(sky.clientHeight / 2)
    // Keep the moon in the margin, aligned to the intro rather than the
    // bottom of an expanding mobile viewport.
    const small = sky.clientWidth <= 700
    const moon = {
      x: Math.round(sky.width * (small ? 0.936 : sky.width < 530 ? 0.875 : 0.821)),
      y: small
        ? Math.round((101 + Math.min(40, sky.clientWidth * 0.0745) * 1.2) / 2)
        : Math.min(82, Math.max(61, Math.round(sky.height * 0.17))),
      radius: small
        ? Math.min(10, Math.round(0.046 * sky.width))
        : Math.min(23, Math.round(0.023 * sky.width)),
    }
    if(small) { moon.x=Math.round(sky.width*0.933); moon.y=Math.round((document.querySelector('#stats').getBoundingClientRect().top + window.scrollY + 10) / 2) }
    drawSky(sky.getContext('2d'), sky.width, sky.height, 0, moon)
  }
  resize()
  let resizing
  window.addEventListener('resize', () => {
    clearTimeout(resizing)
    resizing = setTimeout(resize, 110)
  })
  drawRoof(document.querySelector('#roof').getContext('2d'))
  const block = document.querySelector('#rooms')
  function update(room, me) {
    let el = windows.get(room.id)
    const mine = room.id === me
    if (!el) {
      el = document.createElement('button')
      el.id = 'room-' + room.id
      el.innerHTML = `<canvas width="160" height="104" aria-hidden="true"></canvas>
        <span class="strip"><i class="led"></i><span class="who"></span><span class="doing"></span></span>`
      if (room.id % 3 === 1) {
        const label = document.createElement('span')
        label.className = 'floor'
        label.textContent = String(Math.ceil(room.id / 3)).padStart(2, '0') + 'F'
        el.append(label)
      }
      el.onclick = () => visit(room.id)
      windows.set(room.id, el)
      observer.observe(el)
    }
    const key = JSON.stringify([room, me, locale()])
    if (el.key !== key) {
      el.key = key
      el.room = room
      const doing = room.lit ? activities()[room.activity] : t('已熄灯', 'Lights out')
      el.className = 'window' + (room.lit ? '' : ' dim') + (mine ? ' mine' : '')
      const who = mine ? t('我的房间', 'My Room') : room.name
      el.setAttribute(
        'aria-description',
        t(`${number(room.id)} 室`, `Room ${number(room.id)}`) +
          (mine ? t('，', ', ') + room.name : room.demo ? t('，示例房间', ', Sample room') : '')
      )
      el.querySelector('.who').textContent = who
      el.querySelector('.doing').textContent = doing
      if (visible.has(el)) paint(el, room)
    }
    return el
  }
  let lastIds
  return ({ rooms, me }, weather) => {
    const ordered = rooms.slice().sort((a, b) => Math.ceil(b.id / 3) - Math.ceil(a.id / 3) || a.id - b.id)
    const ids = locale() + ':' + ordered.map((r) => r.id).join(',')
    const elements = ordered.map((r) => update({ ...r, weather }, me))
    if (lastIds !== ids) {
      const kept = new Set(elements)
      for (const [id, element] of windows)
        if (!kept.has(element)) {
          observer.unobserve(element)
          visible.delete(element)
          windows.delete(id)
        }
      // Account for blocks as well as vacancies. Never shift another person's
      // room into a different floor when the room on their left is hidden.
      const layout = []
      const floors = new Set(ordered.map((r) => Math.ceil(r.id / 3)))
      for (const floor of floors) {
        for (let i = 1; i <= 3; i++) {
          const el = windows.get((floor - 1) * 3 + i)
          if (el) {
            layout.push(el)
            continue
          }
          const slot = document.createElement('div')
          slot.className = 'window shutter'
          slot.setAttribute('aria-hidden', 'true')
          slot.innerHTML = `<div class="blind"></div><span class="strip">${t('窗帘已拉上', 'Curtains closed')}</span>`
          if (i === 1) slot.innerHTML += `<span class="floor">${String(floor).padStart(2, '0')}F</span>`
          layout.push(slot)
        }
      }
      const focus = document.activeElement
      block.replaceChildren(...layout)
      if (block.contains(focus)) focus.focus({ preventScroll: true })
      lastIds = ids
    }
  }
}
