import { existsSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { demoNight, summarizeNight } from '../lib/night-metrics.js'
import { privatePath } from './backup.js'

const names = {
  admission: '入住中位用时',
  interaction: '主动互动',
  response: '收到回应',
  n1: '次夜回访',
  n7: '第七夜回访',
  referral: '分享入口入住',
}
const statuses = { met: '达标', below: '未达标', small: '样本不足', waiting: '观察中' }
const label = (data) => data.source === 'synthetic' ? '合成演示 · 虚构样本' : '本地汇总 · 仅供运营查看'
const seconds = (ms) => ms === null ? '—' : ms / 1000 + ' 秒'
const beijing = (data) => '截至北京时间 ' + data.asOfBeijing
const sample = (m) => m.n + ' / ' + m.d
const result = (m) => m.p50Ms !== undefined ? seconds(m.p50Ms) : m.percent === null ? '—' : m.percent + '%'
const goal = (m) => m.targetMs !== undefined ? '≤ ' + seconds(m.targetMs) : '≥ ' + m.target + '%'
const title = (data) => !data.available ? '此库尚无夜间统计表' : data.residents + ' 位新住户'
const measure = (m) => [
  m.pending && m.pending + ' 人待观察',
  m.unknown && m.unknown + ' 人无法计时',
].filter(Boolean).join(' · ')
const breakdown = (d) => '首次通过房间链接进入的有 ' + d.referral.room +
  ' 人，通过观察报告链接进入的有 ' + d.referral.report + ' 人。入住后 24 小时内有 ' + d.shareIntents24h +
  ' 人尝试分享，两组人数可能重叠。'

export function textNight(data) {
  const lines = [label(data), beijing(data), title(data)]
  for (const [key, name] of Object.entries(names)) {
    const m = data[key]
    const count = (key === 'admission' ? '30 秒内 ' : '') + sample(m)
    lines.push([name, result(m), count, goal(m), statuses[m.status], measure(m)].filter(Boolean).join('  '))
  }
  lines.push('入住 P90 ' + seconds(data.admission.p90Ms), breakdown(data),
    '每日 06:00 换夜。互动、回应按入住后 24 小时计算。各指标满 ' + data.pilotSize + ' 人才判断。')
  return lines.join('\n')
}

// 100 windows, not 100 individual people. Stagger their order across five
// buildings so that a small change is also visible in a side-by-side comparison.
function skyline(m) {
  const lit = m.d ? Math.round(100 * m.n / m.d) : 0
  let towers = ''
  for (let i = 0; i < 5; i++) {
    const y = [57, 41, 30, 60, 48][i]
    let windows = ''
    for (let j = 0; j < 20; j++) {
      const light = ((i * 20 + j) * 73) % 100 < lit
      windows += `<rect x="${6 + j % 4 * 9}" y="${8 + 9 * Math.floor(j / 4)}" width="5" height="6" fill="${light ? '#ffd080' : '#444d7b'}"/>`
    }
    towers += `<g transform="translate(${2 + i * 48} ${y})">
      <path fill="#292e55" d="M0 0h44v${122 - y}H0zM5 0v-6h11v6"/>
      <path fill="#68769e" d="M0 0h44v3H0zM4 -7h13v2H4z"/>${windows}</g>`
  }
  return `<svg aria-hidden="true" viewBox="0 0 240 126" shape-rendering="crispEdges">
  <path fill="#fff0ae" d="M16 10h7v4h-5v9h5v4h9v-4h4v7h-5v4H16v-4h-4V15h4z"/>
  <path fill="#b7caf7" d="M49 26h3v3h-3zM81 8h2v2h-2zM184 8h3v8h-3zM181 11h9v2h-9zM144 19h2v2h-2zM221 29h2v2h-2z"/>
  ${towers}<path fill="#596589" d="M0 122h240v3H0z"/></svg>`
}

function measureRow(name, m) {
  const note = measure(m)
  return `<tr>
    <th scope="row">${name}${note ? '<small>' + note + '</small>' : ''}</th>
    <td><b>${result(m)}</b><small>${sample(m)}</small></td>
    <td>${goal(m)}</td><td class="${m.status}">${statuses[m.status]}</td></tr>`
}

function cohortRow(g) {
  // Display only the generated ISO date, never raw SQLite values.
  return `<tr><th scope="row">${g.night}</th><td>${g.size}</td>
    <td>${g.full ? g.response + ' / ' + g.full : '待观察'}</td>
    <td>${g.n1 ?? '待观察'}</td><td>${g.n7 ?? '待观察'}</td></tr>`
}

export function htmlNight(data) {
  const r = data.response
  const hint = r.d
    ? '每扇亮窗约代表 1 个百分点。'
    : '还没有住满 24 小时的样本。'
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>夜猫公寓 · 夜间观察 · ${label(data)}</title>
<style>
:root{color-scheme:dark;--fog:#b3bddc;--light:#ffd282;--mint:#91dfcf;--edge:#353e62}
*{box-sizing:border-box}
body{margin:auto;max-width:960px;background:#10142a;color:#f5f0e7;padding:24px clamp(12px,5vw,54px) 48px;font:16px/1.6 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
header,.focus{display:flex;align-items:center;justify-content:space-between;gap:20px}
header{border-bottom:1px solid var(--edge);padding-bottom:14px}
time,p,small{color:var(--fog);font-size:14px}
.focus{padding:24px 0;border-bottom:1px solid var(--edge)}
h1{font-size:clamp(22px,3.7vw,34px);line-height:1.3;margin:10px 0 6px}
h2{margin:30px 0 8px;font-size:20px}
b{font-weight:650}strong,.below{color:var(--light)}.met{color:var(--mint)}
figure{margin:0;width:38%;max-width:280px}svg{display:block;width:100%}
p{margin:6px 0} small{display:block;font-size:13px;font-weight:400;margin-top:4px}
table{width:100%;border-collapse:collapse;line-height:1.4;font-size:15px}
th,td{padding:12px 6px;text-align:right;border-bottom:1px solid var(--edge);overflow-wrap:anywhere}
th:first-child{text-align:left;padding-left:0}td:last-child,th:last-child{padding-right:0}
thead th,.small,.waiting{color:var(--fog);font-weight:400}
footer{margin-top:26px}
@media(max-width:620px){
  body{padding:16px 12px 32px}header,.focus{align-items:flex-start;flex-direction:column;gap:2px}
  .focus{padding:16px 0;position:relative}.focus div{width:66%}.focus figure{position:absolute;right:0;bottom:20px;width:32%}
  header,p,time{font-size:13px}h1{font-size:20px}h2{font-size:17px;margin-top:24px}
  table{font-size:12px}th,td{padding:10px 3px}small{font-size:11px}
  .goals th:first-child{width:34%}
}
@media print{body{print-color-adjust:exact}tr{break-inside:avoid}}
</style></head><body>
<header><b>夜猫公寓　夜间观察</b><time datetime="${data.asOfBeijing.replace(' ','T')}+08:00">${beijing(data)}</time></header>
<main>
<section class="focus">
  <div><strong>${label(data)}</strong>
    <h1>${title(data)}</h1>
    <p>入住后 24 小时内收到回应<br><strong>${result(r)}</strong>　${sample(r)} 人</p>
    <small>${hint}</small>
  </div><figure>${skyline(r)}</figure>
</section>
<section><h2>第一晚和之后</h2>
<table class="goals" aria-label="试住目标与实际样本"><thead><tr><th>指标</th><th>结果与样本</th><th>目标</th><th>判断</th></tr></thead>
<tbody>${Object.entries(names).map(([k, name]) => measureRow(name, data[k])).join('')}</tbody></table>
<p>入住用时从首次可计访问算起，P90 为 ${seconds(data.admission.p90Ms)}。首行小字为 30 秒内入住人数与可计时入住人数。</p>
<p>互动和回应只看入住后的头 24 小时。每项分母满 ${data.pilotSize} 人再判断达标情况。</p>
<p>${breakdown(data)}标记可能被改写或丢失，不能据此证明传播效果。</p>
</section>
<section><h2>按入住夜看回音</h2>
${data.cohorts.length ? `<table aria-label="按首次入住夜分组"><thead><tr>
<th>入住夜</th><th>入住</th><th>回应 / 满期</th><th>次夜</th><th>第七夜</th>
</tr></thead><tbody>${data.cohorts.map(cohortRow).join('')}</tbody></table>` : '<p>尚无可统计的入住夜。</p>'}
<p>北京时间 06:00 换夜。满期指入住满 24 小时。次夜和第七夜只统计当夜前台回访人数，整夜结束后再计入。</p>
</section></main>
<footer><p>一份浏览器身份只计一次。更换设备或清除 Cookie 可能重复计数。小样本汇总请勿公开。</p></footer>
</body></html>`
}

function readLocal() {
  const file = join(process.env.DATA_DIR || './data', 'two-am.sqlite')
  if (!existsSync(file)) throw new Error('请先启动公寓，或加 --demo 查看合成样本')
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    db.exec('PRAGMA busy_timeout=5000; PRAGMA query_only=ON; PRAGMA trusted_schema=OFF')
    return summarizeNight(db)
  } finally {
    db.close()
  }
}

function main(args) {
  const synthetic = args[0] === '--demo' || args[0] === '--demo-pilot'
  const pilot = args[0] === '--demo-pilot'
  const flags = synthetic ? args.slice(1) : args
  const html = flags.length === 2 && flags[0] === '--html'
  const json = flags.length === 1 && flags[0] === '--json'
  if (flags.length && !html && !json) throw new Error(
    '用法 node scripts/night-metrics.js [--demo | --demo-pilot] [--json | --html 新文件.html]'
  )
  const data = synthetic ? demoNight({ pilot }) : readLocal()
  if (html) {
    if (!/\.html$/i.test(flags[1])) throw new Error('请使用 .html 文件名')
    const file = privatePath(flags[1])
    writeFileSync(file, htmlNight(data), { flag: 'wx', mode: 0o600 })
    console.log(label(data) + ' · ' + file)
  } else console.log(json ? JSON.stringify(data, null, 2) : textNight(data))
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
