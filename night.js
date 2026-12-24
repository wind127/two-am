const memory = new Map()
import { $, show, dialog, action } from './common.js'
import { drawRoom } from './room-art.js'
import { drawWeather, weatherNames } from './weather.js'
import { rewards } from './rewards.js'
import { drawSky } from './sky.js'

const layer = $('#weather-layer')
const ctx = layer.getContext('2d')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
let selection = 'auto',
  current,
  frame = 0,
  timer
try {
  const saved = memory.get('twoam-weather')
  if (Object.hasOwn(weatherNames, saved)) selection = saved
} catch {}

export const weatherFor = (state) => (selection === 'auto' ? state.weather : selection)
function paint() {
  ctx.clearRect(0, 0, layer.width, layer.height)
  drawWeather(ctx, layer.width, layer.height, current, frame)
}
function animate() {
  clearInterval(timer)
  frame = 0
  paint()
  if (current === 'clear' || reduce.matches || document.hidden) return
  timer = setInterval(() => {
    if (dialog.open) return
    frame = (frame + 1) % 86400
    paint()
  }, 1000 / 12)
}
export function updateSky(state) {
  const chosen = weatherFor(state)
  if (current === chosen) return
  current = chosen
  $('#weather-name').textContent = weatherNames[current]
  $('#weather').setAttribute('aria-label', '窗外天气 · ' + weatherNames[current])
  animate()
}
const observer = new ResizeObserver(() => {
  layer.width = Math.ceil(layer.clientWidth / 2)
  layer.height = Math.ceil(layer.clientHeight / 2)
  paint()
})
observer.observe(layer)
reduce.addEventListener('change', animate)
document.addEventListener('visibilitychange', animate)

export function weatherPanel(state, update) {
  const next = new Date(state.changesAt + 28800000).toISOString().slice(11, 16)
  const choices = [['auto', '跟随公寓'], ...Object.entries(weatherNames)]
  show(
    '窗外天气',
    `
    <canvas id="forecast" class="banner" width="248" height="95" aria-label="天气预览"></canvas>
    <p>全楼此刻是<strong>${weatherNames[state.weather]}</strong>。北京时间 ${next} 将转为${weatherNames[state.nextWeather]}。</p>
    <div class="switches">${choices.map(([id, name]) => `<button data-sky="${id}" aria-pressed="${id === selection}">${name}</button>`).join('')}</div>
    <p class="small explanation">公寓每三小时换一次天气。单独选择的天气只影响你的屏幕和此刻拍的照片，每晚两点的合影保留全楼天气。</p>`,
    'weather'
  )
  const canvas = $('#forecast')
  function sample() {
    const c = canvas.getContext('2d')
    drawSky(c, 248, 95, 0, { x: 204, y: 21, radius: 10 })
    drawWeather(c, 248, 95, current, 0)
    canvas.setAttribute('aria-label', weatherNames[current] + '预览')
  }
  sample()
  for (const button of document.querySelectorAll('[data-sky]')) {
    button.onclick = () => {
      selection = button.dataset.sky
      try {
        memory.set('twoam-weather', selection)
      } catch {}
      update()
      sample()
      for (const item of document.querySelectorAll('[data-sky]'))
        item.setAttribute('aria-pressed', button === item)
    }
  }
}

export function collection(room, days, equip, back) {
  const next = rewards.find((r) => days < r.day)
  show(
    '窗台收藏',
    `
    <div class="field"><strong>在公寓的第 ${days} 天</strong><span class="small">${rewards.filter((r) => days >= r.day).length} / 3 件</span></div>
    <div class="stamps" aria-hidden="true">${Array.from({ length: 7 }, (_, i) => `<span class="${i < days ? 'lit' : ''}">${i + 1}</span>`).join('')}</div>
    <p class="small">按北京时间，每个到访日算一次，不必连续。${next ? `还差 ${next.day - days} 天就能领到${next.name}。` : '三件礼物都已经收齐了。'}</p>
    <div id="collection"></div>
    <div class="actions">${action('backRoom', 'window', '回到房间')}</div>`,
    'growth'
  )
  for (const item of rewards) {
    const el = document.createElement('div')
    el.className = 'reward'
    const ready = days >= item.day,
      placed = room.decor === item.decor
    el.innerHTML = `<canvas width="160" height="104" aria-label="${item.name}房间预览"></canvas>
      <div><strong>${item.name}</strong><p class="small">${item.detail}</p>
        ${ready && !placed ? `<button aria-label="摆放${item.name}">摆上窗台</button>` : `<small>${placed ? '已摆放' : `第 ${item.day} 天解锁`}</small>`}
      </div>`
    drawRoom(el.querySelector('canvas').getContext('2d'), { ...room, decor: item.decor, lit: true })
    if (ready && !placed) el.querySelector('button').onclick = () => equip(item.decor)
    $('#collection').append(el)
  }
  $('#backRoom').onclick = back
}
