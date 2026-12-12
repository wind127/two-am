const $ = (selector) => document.querySelector(selector)
const key = location.hash.slice(1)
history.replaceState(null, '', '/')
const types = { lamp: '留灯', radio: '午夜电台', bottle: '漂流瓶', note: '便签', room: '房间' }
const states = { pending: '待处理', hidden: '已隐藏', dismissed: '已忽略', restored: '已恢复' }
const names = { hide: '隐藏', dismiss: '忽略', restore: '恢复' }
let current = 'reviews',
  serial = 0,
  last

async function request(body) {
  const headers = { Authorization: 'Bearer ' + key }
  const opts = { headers, signal: AbortSignal.timeout(8500) }
  if (body) {
    opts.method = 'POST'
    headers['Content-Type'] = 'application/json'
    opts.body = JSON.stringify(body)
  }
  const res = await fetch(body ? '/review' : '/dashboard', opts)
  const result = await res.json()
  if (!res.ok) throw new Error(result.error)
  return result
}

const notify = (s) => ($('#notice').textContent = s)
function make(tag, text) {
  const el = document.createElement(tag)
  el.textContent = text
  return el
}
function button(label, act) {
  const b = make('button', label)
  b.onclick = async () => {
    b.disabled = true
    try {
      await act(b)
    } catch (e) {
      notify(e.message)
    } finally {
      b.disabled = false
    }
  }
  return b
}
function render(row) {
  const item = document.createElement('article')
  const line = document.createElement('div')
  line.className = 'row'
  const date = new Date(row.createdAt + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ')
  const display = document.createElement('div')
  const open = button('查看内容', async (btn) => {
    if (display.childElementCount) {
      display.replaceChildren()
      btn.textContent = '查看内容'
      return
    }
    const { status, currentContent: c, revision } = await request({ action: 'show', id: row.id })
    if (!item.isConnected) return
    if (status !== row.status) return refresh()
    btn.textContent = '收起内容'
    display.append(
      make('blockquote', c ? [c.name, c.message, c.text].filter(Boolean).join('\n') : '内容已移除'),
    )
    const actions = document.createElement('div')
    actions.className = 'row'
    const allowed =
      status === 'hidden' ? ['restore'] : status === 'pending' ? (c ? ['hide', 'dismiss'] : ['dismiss']) : []
    let confirm
    for (const action of allowed) {
      const decide = button(names[action], async () => {
        if (confirm !== action) {
          confirm = action
          for (const b of actions.children) b.textContent = b.dataset.label
          decide.textContent = '确认' + names[action]
          return
        }
        for (const b of actions.children) b.disabled = true
        await request({ action, id: row.id, revision })
        await refresh()
        notify('已' + names[action] + ' · 举报 #' + row.id)
      })
      decide.dataset.label = names[action]
      actions.append(decide)
    }
    display.append(actions)
  })
  line.append(
    make('strong', '#' + row.id + '　' + (types[row.kind] || '其他')),
    make('span', row.reason),
    make('small', states[row.status] + ' · ' + date),
    open,
  )
  item.append(line, display)
  $('#queue').append(item)
}
async function refresh(more = false) {
  const ticket = ++serial
  notify('正在读取…')
  const review = current === 'reviews'
  $('#desk').hidden = !review
  $('#report').replaceChildren()
  if (!more) {
    $('#queue').replaceChildren()
    $('#more').hidden = true
  }
  try {
    const [data, list] = await Promise.all([
      request(),
      review && request({ action: 'list', filter: $('#filter').value, before: more ? last : undefined }),
    ])
    if (ticket !== serial) return
    $('#urgent').textContent = data.pending || ''
    if (!review) {
      // Mount once with the final document. A pending blank srcdoc navigation
      // can otherwise race a fast dashboard response in WebKit.
      const frame = document.createElement('iframe')
      frame.title = '运营汇总'
      frame.setAttribute('sandbox', '')
      frame.srcdoc = data[current]
      $('#report').append(frame)
    } else {
      for (const row of list.reports) render(row)
      last = list.reports.at(-1)?.id
      $('#more').hidden = list.reports.length < 50
      if (!$('#queue').childElementCount) $('#queue').textContent = '这个分类下没有举报。'
    }
    notify('待处理 ' + data.pending + ' 条 · 刚刚更新')
  } catch (e) {
    if (ticket === serial) notify(e.message)
  }
}
for (const nav of document.querySelectorAll('[data-view]'))
  nav.onclick = () => {
    current = nav.dataset.view
    for (const item of document.querySelectorAll('[data-view]'))
      item.setAttribute('aria-pressed', item === nav)
    refresh()
  }
$('#filter').onchange = () => refresh()
$('#more').onclick = () => refresh(true)
$('#update').onclick = () => refresh()
refresh()
