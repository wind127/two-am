const memory = new Map()
import { $, show, dialog, action } from './common.js'
import { drawRoom } from './room-art.js'
import { drawWeather, weatherNames } from './weather.js'
import { rewards } from './rewards.js'
import { drawSky } from './sky.js'
import { t } from './i18n.js'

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
  $('#weather-name').textContent = weatherNames[chosen]
  $('#weather').setAttribute('aria-label', t('窗外天气 · ', 'Weather · ') + weatherNames[chosen])
  if (current === chosen) return
  current = chosen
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
  const choices = [['auto', t('跟随公寓', 'Auto')], ...Object.entries(weatherNames)]
  show(
    t('窗外天气', 'Weather'),
    `
    <canvas id="forecast" class="banner" width="248" height="95" aria-label="${t('天气预览', 'Weather preview')}"></canvas>
    <p>${t(
      `全楼此刻是<strong>${weatherNames[state.weather]}</strong>。北京时间 ${next} 将转为${weatherNames[state.nextWeather]}。`,
      `Current weather · <strong>${weatherNames[state.weather]}</strong>. Next up at ${next} Beijing time · ${weatherNames[state.nextWeather]}.`,
    )}</p>
    <div class="switches">${choices.map(([id, name]) => `<button data-sky="${id}" aria-pressed="${id === selection}">${name}</button>`).join('')}</div>
    <p class="small explanation">${t('公寓每三小时换一次天气。单独选择的天气只影响你的屏幕和此刻拍的照片，每晚两点的合影保留全楼天气。', 'The weather changes every three hours. Your choice only affects your view and live photos. The 2 AM group photo uses the building’s weather.')}</p>`,
    'weather'
  )
  const canvas = $('#forecast')
  function sample() {
    const c = canvas.getContext('2d')
    drawSky(c, 248, 95, 0, { x: 204, y: 21, radius: 10 })
    drawWeather(c, 248, 95, current, 0)
    canvas.setAttribute('aria-label', weatherNames[current] + t('预览', ' preview'))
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
    t('窗台收藏', 'Windowsill Gifts'),
    `
    <div class="field"><strong>${t(`在公寓的第 ${days} 天`, `Day ${days} at Two AM`)}</strong><span class="small">${rewards.filter((r) => days >= r.day).length} / 3 ${t('件', 'gifts')}</span></div>
    <div class="stamps" aria-hidden="true">${Array.from({ length: 7 }, (_, i) => `<span class="${i < days ? 'lit' : ''}">${i + 1}</span>`).join('')}</div>
    <p class="small">${t('按北京时间，每个到访日算一次，不必连续。', 'Each day you visit counts once, even if you skip a day. Days follow Beijing time. ')}${next ? t(`还差 ${next.day - days} 天就能领到${next.name}。`, `Visit on ${next.day - days} more ${next.day - days === 1 ? 'day' : 'days'} to unlock the ${next.name}.`) : t('三件礼物都已经收齐了。', 'You’ve collected all three gifts.')}</p>
    <div id="collection"></div>
    <div class="actions">${action('backRoom', 'window', t('回到房间', 'Back to Room'))}</div>`,
    'growth'
  )
  for (const item of rewards) {
    const el = document.createElement('div')
    el.className = 'reward'
    const ready = days >= item.day,
      placed = room.decor === item.decor
    el.innerHTML = `<canvas width="160" height="104" aria-label="${t(`${item.name}房间预览`, `Room preview with ${item.name}`)}"></canvas>
      <div><strong>${item.name}</strong><p class="small">${item.detail}</p>
        ${ready && !placed ? `<button aria-label="${t('摆放', 'Display ') + item.name}">${t('摆上窗台', 'Display')}</button>` : `<small>${placed ? t('已摆放', 'On display') : t(`第 ${item.day} 天解锁`, `Unlocks on day ${item.day}`)}</small>`}
      </div>`
    drawRoom(el.querySelector('canvas').getContext('2d'), { ...room, decor: item.decor, lit: true })
    if (ready && !placed) el.querySelector('button').onclick = () => equip(item.decor)
    $('#collection').append(el)
  }
  $('#backRoom').onclick = back
}
