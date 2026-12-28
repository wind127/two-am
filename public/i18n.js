// Language is a display preference. Shared rendering modules also run in Node.
let language = 'zh'
export const locale = () => (language === 'en' ? 'en-US' : 'zh-CN')
export const isEnglish = () => language === 'en'
export const t = (zh, en) => (isEnglish() ? en : zh)
export const isSolo = () => !!globalThis.document?.getElementById?.('solo')

export function browserLanguage(languages) {
  for (const tag of languages) {
    const code = tag.toLowerCase().split(/[-_]/)[0]
    if (code === 'zh' || code === 'en') return code
  }
  return 'en'
}

const key = 'twoam-language'
function readPreference() {
  try {
    // The preview keeps no browser storage. A fragment survives refresh and stays off the wire.
    return isSolo() ? new URLSearchParams(location.hash.slice(1)).get('lang') : localStorage.getItem(key)
  } catch {
    return null
  }
}

export function initLanguage(redraw) {
  const picker = document.querySelector('#language')
  const modal = document.querySelector('dialog')
  const saved = readPreference()
  picker.value = saved === 'zh' || saved === 'en' ? saved : 'auto'
  // Capture only fixed labels in the page shell, never user text or dialog contents.
  const labels = Array.from(document.querySelectorAll('[data-en]'), (node) => [node, node.textContent])
  function apply() {
    const preferred = navigator.languages?.length ? navigator.languages : [navigator.language || '']
    language = picker.value === 'auto' ? browserLanguage(preferred) : picker.value
    document.documentElement.lang = locale()
    for (const [node, zh] of labels) node.textContent = t(zh, node.dataset.en)
    document.querySelector('#language-code').textContent = t('中', 'EN')
    picker.title = t('选择语言', 'Choose language')
    redraw()
  }
  picker.onchange = () => {
    try {
      if (isSolo()) {
        const url = new URL(location.href)
        url.hash = picker.value === 'auto' ? '' : 'lang=' + picker.value
        history.replaceState(null, '', url)
      } else if (picker.value === 'auto') localStorage.removeItem(key)
      else localStorage.setItem(key, picker.value)
    } catch {
      // Storage can be disabled. Switching still works for this page.
    }
    apply()
  }
  // Let an open dialog finish in its original language, preserving any drafts.
  window.addEventListener('languagechange', () => {
    if (picker.value !== 'auto') return
    if (modal?.open) modal.addEventListener('close', apply, { once: true })
    else apply()
  })
  apply()
}
