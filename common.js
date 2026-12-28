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

export {api} from './solo-api.js'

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
