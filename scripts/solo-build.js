// A build-time adapter for a clearly labelled, memory-only walkthrough.
// The hosted preview never includes server code, production data or an API URL.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { renderLoop } from '../public/music.js'

const root = resolve(import.meta.dirname, '..')
const src = join(root, 'public')
const dist = join(root, '.tmp', 'solo-v4', 'dist')
mkdirSync(join(dist, 'radio'), { recursive: true })
const read = (name) => readFileSync(join(src, name), 'utf8')
function change(source, original, replacement) {
  const text = source.replace(original, replacement)
  if (text === source) throw new Error('未匹配到试住版内容 ' + String(original).slice(0, 90))
  return text
}
const guide = `<p>欢迎来试住。这里有 18 间样板房和两位虚构邻居，所有回音都是模拟。刷新或离开页面后，试住记录会消失。</p>
<p><strong>屋顶夜话</strong><br>点「留一盏灯」或「昨夜回音」，接一盏示例灯，换一段电台故事，看看模拟的两点观察。自己留灯或投稿也会收到示例感谢。</p>
<p><strong>先点亮房间</strong><br>收到第一封信后，试试给对方回信，再打开「夜猫报告」保存图片。</p>
<p><strong>试试穿越时间</strong><br>写一封 7 天后的信，回到楼顶选择「过七天」，就可以拆信，也能看见窗台的新礼物。</p>
<p>试住内容仅在当前页面模拟。请勿输入敏感信息。举报只会在本页隐藏示例内容。正式多人版需另行部署。</p>`
const guideEn = `<p>Welcome to Solo Preview. Explore 18 sample rooms and meet two fictional neighbors. All responses are simulated. Refreshing or leaving resets the preview.</p>
<p><strong>Rooftop</strong><br>Open Leave a Light On or Last Night’s Echoes to pick up a light, tune in to Midnight Radio or see a sample 2 AM Recap. Leave a light or post a story to get a simulated thank-you.</p>
<p><strong>Light up a room</strong><br>Reply to your first bottle, then save your Night Owl Report.</p>
<p><strong>Time travel</strong><br>Write a letter to yourself seven days from now. Choose “Skip a week” at the top to open it and find new gifts.</p>
<p>Everything is simulated on this page. Avoid private information. Reports only hide sample content locally. Multiplayer requires a separate server.</p>`
const controls = `<aside id="solo" aria-labelledby="solo-title">
 <div><b id="solo-title" data-en="Solo Preview">单人试住</b><span data-en=" · Resets on refresh"> · 虚构邻居 · 刷新重置</span></div>
 <div><span id="solo-day">第 1 天</span><button id="skip-one" data-en="Skip a day">过一天</button><button id="skip-week" data-en="Skip a week">过七天</button></div>
</aside>`
const banner = `
#solo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;background:#191934ef;border-bottom:1px solid #565585;font-size:14px;padding:4px 12px;column-gap:20px}
#solo b,#solo-day{color:var(--gold)}
#solo button{min-height:36px;margin:3px 0 3px 9px;padding:0 12px;color:var(--mint);font:16px var(--pixel)}
#solo-day{display:inline-block;min-width:56px}
#share{display:none!important}
dialog .bar h2:after{content:"试住";font-size:14px;margin-left:9px;color:var(--mint)}
:lang(en) dialog .bar h2:after{content:"Preview"}
@media(max-width:480px){header{padding-top:9px}.intro{padding-top:9px}#solo{font-size:14px}#solo button{min-height:33px}}
`
const timeMachine = `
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
`
for (const name of readdirSync(src)) {
  if (!/^[\w-]+\.(?:js|html|css|svg)$/.test(name)) continue
  let code = read(name)
  if (name === 'index.html') {
    code = change(code, '<body>', '<body>' + controls)
    code = change(code, '<title>', '<title>单人试住 · ')
  }
  if (name === 'common.js')
    code = change(code, /export async function api\([\s\S]*?\n\}/, "export {api} from './solo-api.js'")
  if (name === 'diary.css') code += banner
  if (name === 'app.js') {
    code = change(code, /function guide\(\) \{[\s\S]*?\n\}/,
      'function guide() { return t(' + JSON.stringify(guide) + ', ' + JSON.stringify(guideEn) + ') }')
    code = change(code, 'initLanguage(updateLanguage)', 'initLanguage(() => { updateLanguage(); updateDay(); if (state) refresh() })')
    code = change(code, /  const online = [\s\S]*?\n  \$\('#stats'\)/,
      "  const status = state.me ? t('已入住体验房', 'Moved in') : t('邻居均为模拟', 'Demo neighbors')\n  $('#stats')")
    code = change(code, '${status}</span>', "${status}</span><i class=\"dot\"></i><span>${state.rooms.filter(r => r.demo).length}${t(' 间示例房', ' demo rooms')}</span>")
    code = change(code, "$('#note-heading').append", "if (!room.demo) $('#note-heading').append")
    code = change(code, "notify(t('咚咚，敲过窗了', 'Knock knock!'))",
      "notify(room.demo ? t('咚咚！这是示例房间', 'Knock knock! This is a sample room.') : t('咚咚，敲过窗了', 'Knock knock!'))")
    code = change(code, /const options = (state\.rooms\.filter[^\n]+)/,
      'const candidates = $1\n  const live = candidates.filter(r => !r.demo)\n  const options = live.length ? live : candidates')
    code = change(code, /\$\('#share'\)\.onclick = async [\s\S]*?\n  \$\('#card'\)/, "$('#card')")
    code = change(code, /t\('已提交，请刷新页面检查房间与 Cookie 设置', '[^']+'\)/, "t('请检查当前试住状态', 'Check your preview session.')")
    code = change(code, "window.addEventListener('storage'", "window.addEventListener('solo-storage'")
    code += timeMachine
  }
  if (name === 'porch.js') {
    // The in-memory edition cannot generate persistent deep links.
    code = change(code, /\$\{action\('copy-observation'[^\n]+/, '')
    code = change(code, /  const link = location\.origin[\s\S]*?\n  \$\('#save-observation'\)/,
      "  $('#save-observation')")
  }
  if (['app.js', 'night.js', 'i18n.js'].includes(name)) {
    code =
      'const memory = new Map()\n' +
      code.replaceAll('localStorage.setItem', 'memory.set').replaceAll('localStorage.getItem', 'memory.get').replaceAll('localStorage.removeItem', 'memory.delete')
  }
  if (name === 'house.js') {
    code = change(
      code,
      'drawSky(sky.getContext',
      "if(small) { moon.x=Math.round(sky.width*0.933); moon.y=Math.round(($('#stats').getBoundingClientRect().top + window.scrollY + 10) / 2) }\n    drawSky(sky.getContext".replace(
        "$('#stats')",
        "document.querySelector('#stats')"
      )
    )
  }
  if (/localStorage|sessionStorage|indexedDB|fetch\(['"]\/api|document\.cookie/.test(code))
    throw new Error('试住页面包含持久化或外部 API ' + name)
  writeFileSync(join(dist, name), code)
}
writeFileSync(
  join(dist, 'solo-api.js'),
  readFileSync(join(import.meta.dirname, 'solo-api.js'), 'utf8').replaceAll('../public/', './')
)
copyFileSync(join(import.meta.dirname, 'seeds.js'), join(dist, 'seeds.js'))
copyFileSync(join(src, 'night-type.woff2'), join(dist, 'night-type.woff2'))
copyFileSync(join(root, 'docs', 'OFL.txt'), join(dist, 'OFL.txt'))
for (const song of [1, 2, 3]) writeFileSync(join(dist, 'radio', song + '.wav'), renderLoop(song))
console.log('单人试住页面已就绪', dist)
