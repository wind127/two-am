import { existsSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { demoReport, report } from '../lib/metrics.js'
import { privatePath } from './backup.js'

const names = {
  visitors: '累计访客',
  residents: '新入住',
  d1: '次日留存',
  d7: '第七日留存',
  interaction: '主动互动',
  share: '分享意向',
  reply: '漂流瓶回信率',
  conversion: '访问转入住（辅助）',
}
const statuses = { met: '达到目标', below: '低于目标', small: '样本不足', waiting: '观察中' }
const keys = Object.keys(names)
const unit = (key) => (key === 'reply' ? '封' : '人')
const label = (data) => (data.source === 'synthetic' ? '合成演示 · 虚构样本' : '本地汇总 · 浏览器去重')
const value = (m) => (m.d === undefined ? m.n + ' 人' : m.percent === null ? '—' : m.percent + '%')
const baseline = (m) => m.target + (m.d === undefined ? ' 人' : '%')
const counts = (m) => (m.d === undefined ? '' : m.n + ' / ' + m.d)

function readLocal() {
  const path = join(process.env.DATA_DIR || './data', 'two-am.sqlite')
  if (!existsSync(path)) throw new Error('数据库尚未创建，请先启动公寓，或加 --demo 查看模拟结果')
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    db.exec('PRAGMA busy_timeout=5000; PRAGMA query_only=ON; PRAGMA trusted_schema=OFF')
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='metric_events'").get()) {
      throw new Error('数据库尚无 v2 统计表，请先运行新版服务')
    }
    return report(db)
  } finally {
    db.close()
  }
}

export function textReport(data) {
  const lines = [label(data), '截至北京时间 ' + data.asOfBeijing]
  for (const key of keys) {
    const m = data[key]
    lines.push(
      [
        names[key],
        value(m),
        counts(m),
        '目标 ' + baseline(m),
        statuses[m.status],
        m.pending ? '另有 ' + m.pending + ' ' + unit(key) + '未满观察期' : '',
      ]
        .filter(Boolean)
        .join('  ')
    )
  }
  lines.push('回信率按投瓶后 168 小时内可统计的回信计算。等待打捞的信也计入，未满 168 小时的信暂不计算。')
  return lines.join('\n')
}

function metricRow(key, m) {
  return `<tr>
    <th scope="row">${names[key]}${m.pending ? '<small>' + m.pending + ' ' + unit(key) + '待观察</small>' : ''}</th>
    <td class="drawing" aria-hidden="true"><div class="track"><span style="width:${m.percent ?? 0}%"></span><i style="left:${m.target}%"></i></div></td>
    <td><b>${value(m)}</b><small>${counts(m)}</small></td>
    <td>${baseline(m)}</td>
    <td class="${m.status}">${statuses[m.status]}</td>
  </tr>`
}

function cohortRow(row) {
  const cell = (n) => (n === null ? '<td class="pending">待观察</td>' : '<td>' + n + '</td>')
  return `<tr><th scope="row">${row.day}</th><td>${row.size}</td>${cell(row.d1)}${cell(row.d7)}
    <td>${row.interactions}</td><td>${row.shares}</td></tr>`
}

export function htmlReport(data) {
  const progress = Array.from({ length: data.residents.target }, (_, i) =>
    i < data.residents.n ? '<i class="on"></i>' : '<i></i>'
  ).join('')
  const title = data.source === 'synthetic' ? '夜猫公寓 · 合成演示' : '夜猫公寓 · 本地报告'
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'">
<title>${title}</title>
<style>
:root{color-scheme:dark;--ink:#10142a;--light:#f6f3ec;--muted:#b7bedf;--amber:#ffd381;--rule:#353d61;--lit:#92e6d2}
*{box-sizing:border-box}
body{margin:0 auto;max-width:960px;padding:32px 5vw 52px;background:var(--ink);color:var(--light);font:16px/1.6 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
header,.facade{display:flex;align-items:center;justify-content:space-between;gap:20px}
header{border-bottom:1px solid var(--rule);padding-bottom:14px}
time{color:var(--muted);font-size:14px}
.facade{justify-content:flex-start;gap:42px;padding:36px 0 0}
.windows{display:grid;grid-template-columns:repeat(20,6px);gap:4px 5px;padding:12px 14px 10px;background:#252d4d;border-top:5px solid #666b94;border-bottom:5px solid #4f567d}
.windows i{background:#41486a;height:7px}.windows .on{background:var(--amber);box-shadow:0 0 5px #ffcc6240}
h1{font-size:34px;line-height:1.3;margin:8px 0}
h2{margin:36px 0 8px;font-size:20px}
p{margin:6px 0;color:var(--muted);font-size:15px}
strong,.below{color:var(--amber)}.met{color:var(--lit)}
table{width:100%;border-collapse:collapse;line-height:1.35;font-size:15px}
th,td{padding:12px 6px;text-align:right;border-bottom:1px solid var(--rule)}
th:first-child{text-align:left;padding-left:0}td:last-child,th:last-child{padding-right:0}
thead th,.pending,.waiting,.small,small{color:var(--muted);font-weight:400}
small{display:block;font-size:13px;margin-top:3px}
.drawing{width:30%}
.track{height:8px;background:#343c5e;position:relative}
.track span{display:block;height:100%;background:#96acf8}
.track i{display:block;position:absolute;top:-4px;width:2px;height:16px;background:var(--amber)}
.cohorts th,.cohorts td{font-size:14px;padding-top:9px;padding-bottom:9px}
footer{margin-top:32px}
@media(min-width:960px){body{padding-inline:54px}}
@media(max-width:630px){
  body{padding:18px 14px 36px}header{align-items:flex-start;flex-direction:column;gap:0}
  h1{font-size:20px}h2{margin-top:24px;font-size:17px}p,header,time{font-size:13px}
  .facade{padding-top:24px;gap:12px}.windows{grid-template-columns:repeat(20,3px);gap:3px 2px;padding:6px}.windows i{height:4px}
  .facade strong{font-size:13px}
  table, .cohorts th,.cohorts td{font-size:12px}th,td{padding:9px 2px}.drawing{display:none}
  small{font-size:11px}.cohorts th:first-child{white-space:nowrap}
}
@media print{body{print-color-adjust:exact}tr{break-inside:avoid}}
</style></head><body>
<header><b>夜猫公寓　住户观察</b><time datetime="${data.asOfBeijing.replace(' ', 'T')}+08:00">截至北京时间 ${data.asOfBeijing}</time></header>
<main>
<section class="facade">
  <div class="windows" aria-hidden="true">${progress}</div>
  <div><strong>${label(data)}</strong>
    <h1>${data.residents.n} 位新住户</h1>
    <p>入住目标 ${baseline(data.residents)}　<span class="${data.residents.status}">${statuses[data.residents.status]}</span></p>
    <p>累计访客 ${data.visitors.n} / ${baseline(data.visitors)}　<span class="${data.visitors.status}">${statuses[data.visitors.status]}</span></p>
    <p>每扇亮窗代表首批 ${data.residents.target} 人中的一位。</p>
  </div>
</section>
<section><h2>回访、互动与分享</h2>
<table aria-label="试运行目标与实际样本">
  <thead><tr><th>指标</th><th class="drawing" aria-hidden="true">黄线为目标</th><th>比率与样本</th><th>目标</th><th>结果</th></tr></thead>
  <tbody>${keys
    .filter((key) => data[key].d !== undefined && key !== 'conversion')
    .map((key) => metricRow(key, data[key]))
    .join('')}</tbody>
</table>
<p>回信率以信件计，投瓶后 168 小时内收到可统计的回信才算成功。等待打捞的信也计入，未满 168 小时的信暂不计算。</p>
<p>分母满 ${data.pilotSize} 人或 ${data.pilotSize} 封信后才判断该项是否达标。横线表示暂无可计算的比例。</p>
<p>辅助指标 · 访问转入住 <strong>${value(data.conversion)}</strong>（${counts(data.conversion)}）。参考值 30%，分母排除了已识别的旧住户。</p>
</section>
<section><h2>按入住日看回访人数</h2>
${
  data.cohorts.length
    ? `<table class="cohorts" aria-label="按首次入住日分组">
<thead><tr><th>入住日</th><th>入住</th><th>次日</th><th>第七日</th><th>互动</th><th>分享意向</th></tr></thead>
<tbody>${data.cohorts.map(cohortRow).join('')}</tbody></table>`
    : '<p>尚无新入住。首位住户点亮房间后，重新生成这份报告。</p>'
}
<p>以北京时间自然日分组。次日和第七日的回访只在对应日期结束后计算。待观察的人数不进入留存分母。</p>
</section></main>
<footer><p>互动和分享意向按统计启用后首次入住的独立住户累计。复制链接或保存图片只能代表分享意向。</p>
<p>示例房不计入。一个浏览器身份记为一人，换设备或清理 Cookie 可能重复计数。</p></footer>
</body></html>`
}

function main(args) {
  const pilot = args.includes('--demo-pilot')
  const demo = pilot || args.includes('--demo')
  const flags = args.filter((arg) => arg !== (pilot ? '--demo-pilot' : '--demo'))
  const html = flags[0] === '--html' && flags.length === 2
  const json = flags[0] === '--json' && flags.length === 1
  if (flags.length && !html && !json)
    throw new Error('用法 node scripts/metrics.js [--demo | --demo-pilot] [--json | --html 新文件.html]')
  const data = demo ? demoReport({ pilot }) : readLocal()
  if (html) {
    if (!/\.html$/i.test(flags[1])) throw new Error('请使用 .html 文件名')
    const file = privatePath(flags[1])
    writeFileSync(file, htmlReport(data), { flag: 'wx', mode: 0o600 })
    console.log(label(data) + ' · ' + file)
  } else console.log(json ? JSON.stringify(data, null, 2) : textReport(data))
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  try {
    main(process.argv.slice(2))
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
