import { icon } from './icons.js'
import { t } from './i18n.js'
import { localizeError } from './errors.js'
export const $ = (selector) => document.querySelector(selector)
export const dialog = $('#dialog')
export const body = $('#content')
let timer
export function notify(message) {
  for (const el of document.querySelectorAll('.feedback')) el.textContent = ''
  const el = $(dialog.open ? 'dialog .feedback' : 'body > .feedback')
  el.textContent = message
  clearTimeout(timer)
  timer = setTimeout(() => {
    el.textContent = ''
  }, 3200)
}

export function show(title, html, kind) {
  notify('')
  $('#title').textContent = title
  dialog.dataset.kind = kind
  body.innerHTML = html
  if (!dialog.open) dialog.showModal()
  else $('#close').focus({ preventScroll: true })
  dialog.scrollTop = 0
}

export async function api(path, data, options = {}) {
  const params = { ...options, signal: AbortSignal.timeout(8500) }
  if (data) {
    params.method = 'POST'
    params.headers = { 'Content-Type': 'application/json' }
    params.body = JSON.stringify(data)
  }
  let result, response
  try {
    response = await fetch('/api/' + path, params)
    result = await response.json()
  } catch {
    throw new Error(t('暂时连不上公寓，请检查网络再试', 'Can’t reach the building. Check your connection and try again.'))
  }
  if (!response.ok) throw new Error(localizeError(result.error || '暂时无法完成，请稍后再试'), { cause: result.error })
  return result
}

export async function run(button, task) {
  if (button.disabled) return
  button.disabled = true
  try {
    await task()
  } catch (e) {
    notify(e.message)
  } finally {
    button.disabled = false
  }
}

export function action(id, picture, label, cls = '') {
  return `<button type="button" id="${id}" class="${cls}">${icon(picture)}${label}</button>`
}
