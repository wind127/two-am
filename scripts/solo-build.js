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
const controls = `<aside id="solo" aria-label="单人试住">
 <div><b>单人试住</b> · 虚构邻居 · 刷新重置</div>
 <div><span id="solo-day">第 1 天</span><button id="skip-one">过一天</button><button id="skip-week">过七天</button></div>
</aside>`
const banner = `
#solo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;background:#191934ef;border-bottom:1px solid #565585;font-size:14px;padding:4px 12px;column-gap:20px}
#solo b,#solo-day{color:var(--gold)}
#solo button{min-height:36px;margin:3px 0 3px 9px;padding:0 12px;color:var(--mint);font:16px var(--pixel)}
#solo-day{display:inline-block;min-width:56px}
#share{display:none!important}
dialog .bar h2:after{content:"试住";font-size:14px;margin-left:9px;color:var(--mint)}
@media(max-width:480px){header{padding-top:9px}.intro{padding-top:9px}#solo{font-size:14px}#solo button{min-height:33px}}
`
const timeMachine = `
import { advanceDay,dayOffset } from './solo-api.js'
for (const [id,count] of [['#skip-one',1],['#skip-week',7]]){
 $(id).onclick=()=>run($(id),async()=>{
  if(!state)return
  for(let n=0;n<count;n++)advanceDay()
  $('#solo-day').textContent='第 '+(dayOffset()+1)+' 天'
  await refresh()
  notify(state.due?'未来信到了，去拆信吧':'时间已快进 '+count+' 天')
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
    code = change(
      code,
      /\x60<p>这里是夜猫公寓[\s\S]*?\n    <div class="actions">/,
      String.fromCharCode(96) + guide + '<div class="actions">'
    )
    code = change(
      code,
      /const status = !state\.rooms\.length [^\n]*/,
      "const status = state.me?'已入住体验房':'邻居均为模拟'"
    )
    // Only this offline build includes sample rooms. Keep them visibly labelled
    // and prefer the two simulated neighbors when a visitor wanders.
    code = change(code, '${status}</span>', '${status}</span><i class="dot"></i><span>${state.rooms.filter(r => r.demo).length} 间示例房</span>')
    code = change(code, "mine ? '我的房间 · '", "room.demo ? '示例房间 · ' : mine ? '我的房间 · '")
    code = change(code, "$('#note-heading').append", "if (!room.demo) $('#note-heading').append")
    code = change(code, "notify('咚咚，敲过窗了')", "notify(room.demo ? '咚咚！这是示例房间' : '咚咚，敲过窗了')")
    code = change(code, /const options = (state\.rooms\.filter[^\n]+)/,
      'const candidates = $1\n  const live = candidates.filter(r => !r.demo)\n  const options = live.length ? live : candidates')
    code = change(code, /\$\('#share'\)\.onclick = async [\s\S]*?\n  \$\('#card'\)/, "$('#card')")
    code = change(code, "'已提交，请刷新页面检查房间与 Cookie 设置'", "'请检查当前试住状态'")
    code = change(code, "window.addEventListener('storage'", "window.addEventListener('solo-storage'")
    code += timeMachine
  }
  if (name === 'porch.js') {
    code = change(code, '匿名留一句话，七天内只给一位接灯的住户。每晚可留一盏、接一盏。',
      '单人试住。每晚可以接一盏示例灯，留灯后会收到模拟感谢。')
    code = change(code, '今晚一问。每位住户可匿名回答一次，文字会随机展示给其他住户。',
      '单人试住。可以听听示例投稿，自己的回答只保留在这一页。')
    code = change(code, '服务器明文保存，请勿留下个人信息。', '试住内容仅在本页模拟，刷新重置。')
    code = change(code, '灯留好了，等一位路过的人。', '已模拟留灯，试试打开昨夜回音。')
    code = change(code, '已经播出，谢谢你的声音。', '已模拟投稿，试试打开昨夜回音。')
    code = change(code, '这声谢谢，已经送到。', '已模拟送出感谢。')
    code = change(code, '已送出感谢', '已模拟感谢')
    code = change(code, '匿名投稿', '模拟投稿')
    code = change(code, '按北京时间显示，未读优先。', '以下是模拟回音，未读优先。')
    code = change(code, '${labels[e.kind]}', '示例 · ${labels[e.kind]}')
    code = change(code, 'image.alt = report.date', "image.alt = '模拟数据 · ' + report.date")
    code = change(code, '只统计本公寓亮灯的真实住户。样本少于十份时不展示心情分类。',
      '这张图使用独立的虚构样本。未统计本页的房间和心情。')
    // The in-memory edition cannot generate persistent deep links.
    code = change(code, /\$\{action\('copy-observation'[^\n]+/, '')
    code = change(code, /  const link = location\.origin[\s\S]*?\n  \$\('#save-observation'\)/,
      "  $('#save-observation')")
    code = change(code, "const filename = 'night-'", "const filename = 'demo-night-'")
  }
  if (name === 'portrait.js') code = change(code, '我的深夜人格', '单人试住 · 示例')
  if (['app.js', 'night.js'].includes(name)) {
    code =
      'const memory = new Map()\n' +
      code.replaceAll('localStorage.setItem', 'memory.set').replaceAll('localStorage.getItem', 'memory.get')
  }
  if (name === 'editor.js')
    code = change(
      code,
      /昵称、心情和房间会公开[^<]+/,
      '这里是单人试住，昵称与心情只在此页面模拟。刷新后所有内容重置。'
    )
  if (name === 'letters.js') {
    code = change(
      code,
      /随机投给一位亮灯的邻居。[^']+/,
      '收信人、星星与回信均为模拟。信件仅存于本页面，刷新后清空，请勿输入私人信息。'
    )
    code = change(code, '已提交，等待管理员查看', '仅在本页隐藏，未提交举报')
    code = change(code, 'submit.replaceWith(done)', 'submit.replaceWith(done); await blocked()')
    code = change(
      code,
      /管理员会查看被举报的内容。[^<]+/,
      '这里是单人试住，举报只会模拟隐藏，内容不会发给管理员。'
    )
    code = change(code, '提交举报</button>', '模拟举报</button>')
  }
  if (name === 'diary.js') {
    code = change(
      code,
      /北京时间到期后，在这里拆信。[^<]+/,
      '试住信件仅暂存在本页。回到楼顶快进时间即可拆信，刷新后所有内容消失。'
    )
    code = change(code, /请保留此浏览器的 Cookie[^<]+/, '回到楼顶可以快进时间，刷新后重置。请勿输入隐私。')
    code = change(
      code,
      /点一栋楼可以查看。[^<]+/,
      '这张地图只模拟了两位邻居。你选择的心情仅在当前试住中显示。'
    )
    code = change(code, '公开这份心情', '模拟亮灯')
    code = change(code, '7 天、30 天或 365 天后，回到原来的浏览器看看。', '封好信后，回楼顶试试快进时间。')
    code = change(code, '卡片会展示', '单人试住。卡片会展示')
  }
  if (name === 'house.js') {
    code = change(code, "'，' + room.name : ''", "'，' + room.name : room.demo ? '，示例房间' : ''")
    code = change(
      code,
      'drawSky(sky.getContext',
      "if(small) { moon.x=Math.round(sky.width*0.933); moon.y=Math.round(($('#stats').getBoundingClientRect().top + window.scrollY + 10) / 2) }\n    drawSky(sky.getContext".replace(
        "$('#stats')",
        "document.querySelector('#stats')"
      )
    )
  }
  if (name === 'postcard.js') {
    code = change(code, 'const end = 155', 'const end = room.demo ? 128 : 155')
    code = change(code, /  label\(ctx, room\.name, x [^\n]+/,
      "$&\n  if (room.demo) label(ctx, '示例', x + 156, y + 11, 10, '#bdb7e7', 'right')")
    code = change(code, 'const status = (room.lit', "const status = (room.demo ? '示例 · ' : '') + (room.lit")
    code = change(code, "const stats = '全楼在线 ' + online + ' 人'",
      "const stats = '全楼在线 ' + online + ' 人  ·  另有 ' + rooms.filter(r => r.demo).length + ' 间示例房'")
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
