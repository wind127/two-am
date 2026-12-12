import { $, action, api, body, dialog, notify, run, show } from './common.js'
import { drawHarbour } from './sea-art.js'
import { icon } from './icons.js'

function button(text, handler, className = 'plain') {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = className
  el.textContent = text
  el.onclick = handler
  return el
}

const origin = { room: '房间', note: '便签', bottle: '来信', lamp: '留灯', radio: '午夜电台' }
export function conduct(kind, id, back, blocked, expectedId) {
  const btn = button(
    '举报或屏蔽',
    () => {
      show(
        '举报或屏蔽',
        `
      <p>你可以举报这条${origin[kind]}内容，或屏蔽对方。屏蔽后，双方将看不到彼此的房间、来信和便签。</p>
      <form id="report-form">
        <label class="field"><span>原因</span>
          <select id="reason">
            <option>骚扰或辱骂</option><option>垃圾广告</option><option>泄露隐私</option>
            <option>不适宜的内容</option><option>其他</option>
          </select>
        </label>
        <div class="actions"><button type="submit" class="gold">提交举报</button>
          <button type="button" id="block">屏蔽对方</button></div>
      </form>
      <p class="small">管理员会查看被举报的内容。举报不会自动屏蔽，可在入住指南中解除屏蔽。</p>
      <button class="link" id="cancel">返回</button>`,
        'conduct',
      )
      $('#cancel').onclick = back
      const block = $('#block')
      const submit = $('#report-form [type=submit]')
      $('#report-form').onsubmit = (e) => {
        e.preventDefault()
        run(submit, async () => {
          block.disabled = true
          try {
            await api('report', { kind, id, expectedId, reason: $('#reason').value })
          } finally {
            block.disabled = false
          }
          if (!submit.isConnected || !dialog.open) return
          const done = document.createElement('small')
          done.textContent = '已提交，等待管理员查看'
          submit.replaceWith(done)
          $('#reason').disabled = true
        })
      }
      block.onclick = () =>
        run(block, async () => {
          submit.disabled = true
          try {
            await api('block', { kind, id, expectedId })
          } finally {
            submit.disabled = false
          }
          if (block.isConnected && dialog.open) dialog.close()
          await blocked()
          notify('已屏蔽，可在入住指南中解除')
        })
    },
    'link conduct',
  )
  return btn
}

export async function blockList(refresh) {
  show('屏蔽名单', '<p id="blocked" class="small">正在查看…</p>', 'blocks')
  const list = $('#blocked')
  try {
    const { blocks } = await api('blocks')
    if (!list.isConnected) return
    list.textContent = blocks.length
      ? '按屏蔽来源和北京时间显示，不透露匿名来信者的身份。'
      : '还没有屏蔽任何人。'
    for (const item of blocks) {
      const row = document.createElement('div')
      row.className = 'field block-row'
      row.textContent = item.label
      row.append(
        button(
          '解除屏蔽',
          (e) =>
            run(e.currentTarget, async () => {
              await api('unblock', { id: item.id })
              await refresh()
              if (row.isConnected && dialog.open) {
                await blockList(refresh)
                notify('已解除屏蔽')
              }
            }),
          '',
        ),
      )
      body.append(row)
    }
  } catch (e) {
    list.textContent = e.message
  }
}

function draft(label, placeholder, send, post, drafts, key) {
  const form = document.createElement('form')
  form.className = 'letter-form'
  form.innerHTML = `<label>${label}<textarea maxlength="240" required rows="4" placeholder="${placeholder}"></textarea></label>
    <div class="field"><span class="small remaining">0 / 120</span><button type="submit" class="gold">${icon('bottle')}${send}</button></div>`
  const input = form.querySelector('textarea')
  input.value = drafts.get(key) || ''
  input.oninput = () => {
    drafts.set(key, input.value)
    const length = [...input.value.trim()].length
    form.querySelector('.remaining').textContent = length + ' / 120'
    input.setCustomValidity(length > 120 ? '请缩短到 120 字以内' : '')
  }
  input.oninput()
  form.onsubmit = (e) => {
    e.preventDefault()
    if (!input.value.trim()) return notify('先写几句话吧')
    run(form.querySelector('button'), async () => {
      const text = input.value.trim()
      input.readOnly = true
      try {
        await post(text)
        drafts.delete(key)
      } finally {
        input.readOnly = false
      }
    })
  }
  return form
}

const harbour =
  '<canvas id="harbour" class="banner" width="240" height="94" aria-label="一只装着信的玻璃瓶漂过灯塔"></canvas>'
export function mailbox(state, enroll, refresh, clearBadge) {
  if (!state.me) {
    show(
      '深夜漂流瓶',
      harbour +
        `<p><strong>给还醒着的陌生人写封信。</strong></p>
      <p>瓶子会漂向一扇亮着的窗。收信人可以回一封信，或送你一颗星星。你们都看不到对方的名字和房号。</p>
      <p class="small">先点亮自己的房间，这样回信才找得到你。</p>
      <div class="actions">${action('enroll', 'house', '入住后写信', 'gold')}</div>`,
      'sea-intro',
    )
    drawHarbour($('#harbour'))
    $('#enroll').onclick = enroll
    return
  }
  if (state.restricted) {
    notify('该房间已暂停互动')
    return
  }
  const labels = { write: '写一封', received: '收到', sent: '寄出' }
  const drafts = new Map()
  const request = () => api('bottles?expectedId=' + state.me)
  const post = (path, data = {}) => api('bottles' + path, { ...data, expectedId: state.me })
  let rev = 0,
    active
  async function open(section, toast = '', latest) {
    const token = ++rev
    show(
      '深夜漂流瓶',
      `${harbour}
      <div class="mailnav">${Object.entries(labels)
        .map(([key, name]) => `<button data-section="${key}">${name}</button>`)
        .join('')}</div>
      <div id="mailbody"><p class="small">正在收信…</p></div>`,
      'mail',
    )
    const container = $('#mailbody')
    const valid = () => dialog.open && container.isConnected && token === rev
    drawHarbour($('#harbour'), section === 'sent')
    for (const tab of document.querySelectorAll('[data-section]'))
      tab.onclick = () => open(tab.dataset.section)
    if (toast) notify(toast)
    try {
      const box = latest || (await request())
      if (!valid()) return
      active =
        section ||
        (box.received.some((b) => b.unread) ? 'received' : box.sent.some((b) => b.unread) ? 'sent' : 'write')
      for (const tab of document.querySelectorAll('[data-section]')) {
        const key = tab.dataset.section
        tab.setAttribute('aria-pressed', key === active)
        if (key !== active && box[key]?.some((b) => b.unread)) tab.textContent += ' •'
      }
      container.replaceChildren()
      // Keep the current conversation fresh without erasing an in-progress reply.
      let checking = false
      const signature = (items) =>
        items
          .map((x) => x.id + '-' + x.version)
          .sort()
          .join(',')
      container.addEventListener('sync', async (event) => {
        if (!valid() || checking || container.querySelector('button:disabled')) return
        if (active === 'write' && box.unread === event.detail) return
        checking = true
        try {
          const next = await request()
          if (!valid() || container.querySelector('button:disabled')) return
          if (active === 'write') {
            for (const key of ['received', 'sent']) {
              const tab = $('[data-section="' + key + '"]')
              tab.textContent = labels[key] + (next[key].some((b) => b.unread) ? ' •' : '')
            }
            box.unread = next.unread
            return
          }
          const other = active === 'received' ? 'sent' : 'received'
          $('[data-section="' + other + '"]').textContent =
            labels[other] + (next[other].some((b) => b.unread) ? ' •' : '')
          if (signature(next[active]) === signature(box[active])) return
          if (container.querySelector('textarea')) {
            for (const el of container.querySelectorAll('.letter')) {
              if (!next[active].some((x) => x.id === Number(el.dataset.id))) el.remove()
            }
            if (container.querySelector('textarea')) {
              if (!container.querySelector('.reload'))
                container.prepend(button('来信有更新，点此查看', () => open(active), 'link reload'))
              return
            }
          }
          open(active, '', next)
        } catch {
          /* The next foreground poll will retry. */
        } finally {
          checking = false
        }
      })
      if (active === 'write') {
        container.append(
          draft(
            '写给一位还没睡的人',
            '今天发生了什么小事，让你想找人说说？',
            '放进海里',
            async (text) => {
              const result = await post('', { text })
              if (valid())
                open('sent', result.delivered ? '送到了一扇亮着的窗' : '已放进海里，等下一位邻居捞起')
            },
            drafts,
            'write',
          ),
        )
        const copy = document.createElement('p')
        copy.className = 'small explanation'
        copy.textContent =
          '随机投给一位亮灯的邻居。无人收信时，留给后来捞瓶子的人。每天限 10 封。双方匿名，信件在服务器明文保存，请勿填写联系方式。'
        container.append(copy)
        return
      }
      const incoming = active === 'received'
      const letters = box[active]
      if (incoming) {
        const pick = button(
          '捞一个瓶子',
          (e) =>
            run(e.currentTarget, async () => {
              const { id } = await post('/pick')
              if (!valid()) return
              if (id) open('received', '捞到一封来信')
              else notify('海面很安静，晚一点再来吧')
            }),
          'pickup',
        )
        container.append(pick)
      }
      if (!letters.length) {
        const empty = document.createElement('p')
        empty.className = 'small explanation'
        empty.textContent = incoming
          ? '还没收到信。试试从海里捞一封，或先写给别人。'
          : '这里会留着你寄出的信和收到的回音。'
        container.append(empty)
      }
      for (const letter of letters) {
        const el = document.createElement('article')
        el.className = 'letter'
        el.dataset.id = letter.id
        const stamp = new Date(letter.createdAt).toLocaleString('zh-CN', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
        const status = incoming ? '匿名来信' : letter.delivered ? '已送达' : '漂流中'
        el.innerHTML = `<div class="field"><span>${letter.unread ? '● ' : ''}${status}</span><time>${stamp}</time></div>
          <p class="words"></p><div class="tools-letter"></div>`
        el.querySelector('.words').textContent = letter.text
        const tools = el.querySelector('.tools-letter')
        if (letter.reply) {
          const answer = document.createElement('p')
          answer.className = 'answer'
          answer.textContent = (incoming ? '我的回信　' : '收到回信　') + letter.reply
          tools.before(answer)
        }
        if (incoming && !letter.reply)
          tools.append(
            button(
              '回信',
              (e) => {
                const reply = draft(
                  '回一封信',
                  '把想说的话写在这里…',
                  '寄出回信',
                  async (text) => {
                    await post('/reply', { id: letter.id, text })
                    if (valid()) open('received', '回信已寄出')
                  },
                  drafts,
                  letter.id,
                )
                e.currentTarget.remove()
                el.append(reply)
                reply.querySelector('textarea').focus()
              },
              'reply',
            ),
          )
        if (letter.starred) {
          const star = document.createElement('span')
          star.textContent = incoming ? '★ 已送星' : '★ 收到星星'
          tools.append(star)
        } else if (incoming)
          tools.append(
            button(
              '送星星',
              (e) =>
                run(e.currentTarget, async () => {
                  const btn = el.querySelector('.star')
                  await post('/star', { id: letter.id })
                  if (!valid()) return
                  letter.version |= 2
                  const star = document.createElement('span')
                  star.textContent = '★ 已送星'
                  btn.replaceWith(star)
                  notify('星星已经送到了')
                }),
              'star',
            ),
          )
        if (incoming || letter.reply) tools.append(conduct('bottle', letter.id, () => open(active), refresh))
        container.append(el)
      }
      const ids = letters.filter((b) => b.unread).map((b) => b.id)
      if (ids.length) {
        const versions = Object.fromEntries(letters.map((b) => [b.id, b.version]))
        const result = await post('/read', { ids, versions })
        if (valid()) clearBadge(result.unread)
      }
    } catch (e) {
      if (!valid()) return
      if (!container.querySelector('form,article,button')) container.replaceChildren()
      container.prepend(button('重新收信', () => open(section), 'pickup'))
      notify(e.message)
    }
  }
  open()
}
