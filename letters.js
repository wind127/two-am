import { $, action, api, body, dialog, notify, run, show } from './common.js'
import { drawHarbour } from './sea-art.js'
import { icon } from './icons.js'
import { isEnglish, isSolo, locale, t } from './i18n.js'

function button(text, handler, className = 'plain') {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = className
  el.textContent = text
  el.onclick = handler
  return el
}

const origin = {
  room: ['房间', 'room'],
  note: ['便签', 'note'],
  bottle: ['来信', 'letter'],
  lamp: ['留灯', 'light'],
  radio: ['午夜电台', 'Midnight Radio post'],
}
const reasons = [
  ['骚扰或辱骂', 'Harassment or abuse'],
  ['垃圾广告', 'Spam'],
  ['泄露隐私', 'Privacy violation'],
  ['不适宜的内容', 'Unsuitable content'],
  ['其他', 'Other'],
]

export function conduct(kind, id, back, blocked, expectedId) {
  return button(
    t('举报或屏蔽', 'Report or block'),
    () => {
      const [zh, en] = origin[kind]
      show(
        t('举报或屏蔽', 'Report or block'),
        `
      <p>${t(
        `你可以举报这条${zh}内容，或屏蔽对方。屏蔽后，双方将看不到彼此的房间、来信和便签。`,
        `You can report this ${en} or block the other person. If you block them, neither of you will see the other’s room, letters or notes.`,
      )}</p>
      <form id="report-form">
        <label class="field"><span>${t('原因', 'Reason')}</span>
          <select id="reason">
            ${reasons.map(([zh, en]) => `<option value="${zh}">${t(zh, en)}</option>`).join('')}
          </select>
        </label>
        <div class="actions"><button type="submit" class="gold">${isSolo()
          ? t('模拟举报', 'Try reporting')
          : t('提交举报', 'Submit report')}</button>
          <button type="button" id="block">${t('屏蔽对方', 'Block user')}</button></div>
      </form>
      <p class="small">${isSolo()
        ? t(
            '这里是单人试住，举报只会模拟隐藏，内容不会发给管理员。',
            'In Solo Preview, reporting only hides the content here. Nothing goes to a moderator.',
          )
        : t(
            '管理员会查看被举报的内容。举报不会自动屏蔽，可在入住指南中解除屏蔽。',
            'A moderator will review the content. Reporting doesn’t automatically block anyone. You can unblock people in the Move-in Guide.',
          )}</p>
      <button class="link" id="cancel">${t('返回', 'Back')}</button>`,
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
          done.textContent = isSolo()
            ? t('仅在本页隐藏，未提交举报', 'Hidden here. No report was sent.')
            : t('已提交，等待管理员查看', 'Report sent for review.')
          submit.replaceWith(done)
          $('#reason').disabled = true
          if (isSolo()) await blocked()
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
          notify(t('已屏蔽，可在入住指南中解除', 'Blocked. You can unblock them in the Move-in Guide.'))
        })
    },
    'link conduct',
  )
}

// Both APIs return a fixed source label followed by a Beijing timestamp, never a resident’s name.
function blockLabel(label) {
  if (!isEnglish()) return label
  const [source, time] = label.split(' · ')
  const sources = {
    房间: 'Room',
    便签: 'Note',
    漂流瓶: 'Bottles',
    留灯: 'Light',
    午夜电台: 'Midnight Radio',
    电台: 'Midnight Radio',
  }
  return sources[source] && time ? `${sources[source]} · ${time}` : label
}

export async function blockList(refresh) {
  show(
    t('屏蔽名单', 'Blocked Users'),
    `<p id="blocked" class="small">${t('正在查看…', 'Loading…')}</p>`,
    'blocks',
  )
  const list = $('#blocked')
  try {
    const { blocks } = await api('blocks')
    if (!list.isConnected) return
    list.textContent = blocks.length
      ? t(
          '按屏蔽来源和北京时间显示，不透露匿名来信者的身份。',
          'Each entry shows where and when you blocked someone, in Beijing time. Letter writers stay anonymous.',
        )
      : t('还没有屏蔽任何人。', 'You haven’t blocked anyone.')
    for (const item of blocks) {
      const row = document.createElement('div')
      row.className = 'field block-row'
      row.textContent = blockLabel(item.label)
      row.append(
        button(
          t('解除屏蔽', 'Unblock'),
          (e) =>
            run(e.currentTarget, async () => {
              await api('unblock', { id: item.id })
              await refresh()
              if (row.isConnected && dialog.open) {
                await blockList(refresh)
                notify(t('已解除屏蔽', 'Unblocked.'))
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
    input.setCustomValidity(length > 120 ? t('请缩短到 120 字以内', 'Keep it to 120 characters or fewer.') : '')
  }
  input.oninput()
  form.onsubmit = (e) => {
    e.preventDefault()
    if (!input.value.trim()) return notify(t('先写几句话吧', 'Write a few words first.'))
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

export function mailbox(state, enroll, refresh, clearBadge) {
  const harbour = `<canvas id="harbour" class="banner" width="240" height="94" aria-label="${t(
    '一只装着信的玻璃瓶漂过灯塔',
    'A glass bottle carrying a letter drifts past a lighthouse',
  )}"></canvas>`
  if (!state.me) {
    show(
      t('深夜漂流瓶', 'Bottles'),
      harbour +
        `<p><strong>${t('给还醒着的陌生人写封信。', 'Write to a stranger who’s still awake.')}</strong></p>
      <p>${t(
        '瓶子会漂向一扇亮着的窗。收信人可以回一封信，或送你一颗星星。你们都看不到对方的名字和房号。',
        'Your bottle will drift to a lit window. Whoever finds it can write back once or send you a star. Your names and room numbers stay hidden from each other.',
      )}</p>
      <p class="small">${t('先点亮自己的房间，这样回信才找得到你。', 'Light up your room so replies can find you.')}</p>
      <div class="actions">${action('enroll', 'house', t('入住后写信', 'Light Up My Room'), 'gold')}</div>`,
      'sea-intro',
    )
    drawHarbour($('#harbour'))
    $('#enroll').onclick = enroll
    return
  }
  if (state.restricted) {
    notify(t('该房间已暂停互动', 'Interactions are paused for this room.'))
    return
  }
  const labels = { write: t('写一封', 'Write'), received: t('收到', 'Inbox'), sent: t('寄出', 'Sent') }
  const drafts = new Map()
  const request = () => api('bottles?expectedId=' + state.me)
  const post = (path, data = {}) => api('bottles' + path, { ...data, expectedId: state.me })
  let rev = 0,
    active
  async function open(section, toast = '', latest) {
    const requestId = ++rev
    show(
      t('深夜漂流瓶', 'Bottles'),
      `${harbour}
      <div class="mailnav">${Object.entries(labels)
        .map(([key, name]) => `<button data-section="${key}">${name}</button>`)
        .join('')}</div>
      <div id="mailbody"><p class="small">${t('正在收信…', 'Checking for letters…')}</p></div>`,
      'mail',
    )
    const container = $('#mailbody')
    const valid = () => dialog.open && container.isConnected && requestId === rev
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
                container.prepend(button(t('来信有更新，点此查看', 'See new mail'), () => open(active), 'link reload'))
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
            t('写给一位还没睡的人', 'To someone still awake'),
            t('今天发生了什么小事，让你想找人说说？', 'What’s one little thing from today you’d like to share?'),
            t('放进海里', 'Send to sea'),
            async (text) => {
              const result = await post('', { text })
              if (valid())
                open(
                  'sent',
                  result.delivered
                    ? t('送到了一扇亮着的窗', 'Your bottle reached a lit window.')
                    : t('已放进海里，等下一位邻居捞起', 'Your bottle is drifting, waiting for a neighbor to find it.'),
                )
            },
            drafts,
            'write',
          ),
        )
        const copy = document.createElement('p')
        copy.className = 'small explanation'
        copy.textContent = isSolo()
          ? t(
              '收信人、星星与回信均为模拟。信件仅存于本页面，刷新后清空，请勿输入私人信息。',
              'Recipients, stars and replies are simulated. Letters stay on this page until you refresh. Keep personal details out.',
            )
          : t(
              '随机投给一位亮灯的邻居。无人收信时，留给后来捞瓶子的人。每天限 10 封。双方匿名，信件在服务器明文保存，请勿填写联系方式。',
              'Your bottle goes to a random neighbor with a light on. If no one’s awake, it floats until someone picks it up. Limit of 10 a day. You both stay anonymous. The server stores letters in plain text, so leave out contact details.',
            )
        container.append(copy)
        return
      }
      const incoming = active === 'received'
      const letters = box[active]
      if (incoming) {
        const pick = button(
          t('捞一个瓶子', 'Pick up a bottle'),
          (e) =>
            run(e.currentTarget, async () => {
              const { id } = await post('/pick')
              if (!valid()) return
              if (id) open('received', t('捞到一封来信', 'You found a letter.'))
              else notify(t('海面很安静，晚一点再来吧', 'The sea is quiet. Try again later.'))
            }),
          'pickup',
        )
        container.append(pick)
      }
      if (!letters.length) {
        const empty = document.createElement('p')
        empty.className = 'small explanation'
        empty.textContent = incoming
          ? t('还没收到信。试试从海里捞一封，或先写给别人。', 'No mail yet. Pick up a bottle or write to someone first.')
          : t('这里会留着你寄出的信和收到的回音。', 'Your sent letters and any replies will appear here.')
        container.append(empty)
      }
      for (const letter of letters) {
        const el = document.createElement('article')
        el.className = 'letter'
        el.dataset.id = letter.id
        const stamp = new Date(letter.createdAt).toLocaleString(locale(), {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
        const status = incoming
          ? t('匿名来信', 'Anonymous')
          : letter.delivered
            ? t('已送达', 'Delivered')
            : t('漂流中', 'Adrift')
        el.innerHTML = `<div class="field"><span>${letter.unread ? '● ' : ''}${status}</span><time>${stamp}</time></div>
          <p class="words"></p><div class="tools-letter"></div>`
        el.querySelector('.words').textContent = letter.text
        const tools = el.querySelector('.tools-letter')
        if (letter.reply) {
          const answer = document.createElement('p')
          answer.className = 'answer'
          answer.textContent = (incoming ? t('我的回信　', 'My reply · ') : t('收到回信　', 'Reply · ')) + letter.reply
          tools.before(answer)
        }
        if (incoming && !letter.reply)
          tools.append(
            button(
              t('回信', 'Reply'),
              (e) => {
                const reply = draft(
                  t('回一封信', 'Write back'),
                  t('把想说的话写在这里…', 'Write your reply here…'),
                  t('寄出回信', 'Send reply'),
                  async (text) => {
                    await post('/reply', { id: letter.id, text })
                    if (valid()) open('received', t('回信已寄出', 'Reply sent.'))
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
          star.textContent = incoming ? t('★ 已送星', '★ Star sent') : t('★ 收到星星', '★ Star received')
          tools.append(star)
        } else if (incoming)
          tools.append(
            button(
              t('送星星', 'Send a star'),
              (e) =>
                run(e.currentTarget, async () => {
                  const btn = el.querySelector('.star')
                  await post('/star', { id: letter.id })
                  if (!valid()) return
                  letter.version |= 2
                  const star = document.createElement('span')
                  star.textContent = t('★ 已送星', '★ Star sent')
                  btn.replaceWith(star)
                  notify(t('星星已经送到了', 'Your star arrived.'))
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
      container.prepend(button(t('重新收信', 'Check again'), () => open(section), 'pickup'))
      notify(e.message)
    }
  }
  open()
}
