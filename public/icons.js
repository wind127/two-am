// Compact 16 × 16 glyphs, with inherited ink.
const paths = {
  lantern: 'M7 0h2v2h3v2h2v2h1v5h-2v2h-3v1H9v2H7v-2H6v-1H3v-2H1V6h1V4h2V2h3zM4 6v4h1V6zm3-1v6h2V5zm4 1v4h1V6z',
  town: 'M0 5h4V1h6v6h2V4h4v11H0zm2 2v2h1V7zm4-4v2h2V3zm0 4v2h2V7zm0 4v2h2v-2zm7-4v2h1V7zm0 4v2h1v-2zm-11 0v2h1v-2z',
  bottle: 'M5 0h6v3h-1v2h2v2h2v7h-1v1H3v-1H2V7h2V5h2V3H5zm2 3v3H6v1H5v1H4v3h2v-1h3v1h3V8h-1V7h-1V6H9V3z',
  star: 'M7 0h2v2h1v3h5v2h-2v2h-2v2h1v3h-2v-1H9v-1H7v1H6v1H4v-3h1V9H3V7H1V5h5V2h1z',
  cloud: 'M5 2h5v1h2v3h2v1h2v5h-1v1H1v-1H0V7h2V6h1V3h2zm0 2v4H2v3h12V9h-2V8h-2V5H9V4z',
  sound: 'M1 6h2v5H1zm4-4h2v12H5zm4 2h2v9H9zm4 2h2v4h-2z',
  note: 'M5 3h4V2h6v10h-1v1h-4v-1H9V9h1V8h3V5H9v1H7v7H6v1H2v-1H1v-3h1V9h3z',
  help: 'M4 2h8v2h2v4h-2v1h-2v2H7V8h2V7h2V5H6v2H3V4h1zM7 12h3v3H7z',
  time: 'M5 1h6v1h2v1h1v2h1v6h-1v2h-1v1h-2v1H5v-1H3v-1H2v-2H1V5h1V3h1V2h2zm0 2v1H4v1H3v6h1v1h1v1h6v-1h1v-1h1V5h-1V4h-1V3zm2 1h2v4h2v2H7z',
  photo:
    'M1 4h3V2h7v2h4v1h1v8h-1v1H1v-1H0V5h1zm5 1v1H5v1H4v4h1v1h6v-1h1V7h-1V6h-1V5zm1 2h2v1h1v2H6V8h1zm6-1h1v1h-1z',
  house: 'M7 1h2v1h2v2h2v2h2v2h1v1h-3v6H9v-5H7v5H3V9H0V8h1V6h2V4h2V2h2z',
  dice: 'M3 1h10v1h2v12h-2v1H3v-1H1V2h2zm1 3v2h2V4zm6 0v2h2V4zM7 7v2h2V7zm-3 3v2h2v-2zm6 0v2h2v-2z',
  close:
    'M3 2h2v2h2v2h2V4h2V2h2v1h1v2h-2v2h-2v2h2v2h2v2h-1v1h-2v-2H9v-2H7v2H5v2H3v-1H2v-2h2V9h2V7H4V5H2V3h1z',
  window: 'M1 1h14v12h1v2H0v-2h1zm2 2v4h4V3zm6 0v4h4V3zM3 9v4h4V9zm6 0v4h4V9z',
  mail: 'M1 3h14v10H1zm2 2v1h2v2h2v1h2V8h2V6h2V5h-2v1H9v1H7V6H5V5z',
  link: 'M9 1h5v1h1v5h-1v1h-1v1h-2V7h1V6h1V3h-3v1H9v1H7V3h1V2h1zM5 7v2H4v1H3v3h3v-1h1v-1h2v2H8v1H7v1H2v-1H1V9h1V8h1V7zm4-2h2v2h-1v1H9v1H8v1H7v1H5V9h1V8h1V7h1V6h1z',
  light: 'M5 1h6v1h2v2h1v5h-2v2H4V9H2V4h1V2h2zm0 2v1H4v3h2V5h2V3zm0 9h6v2H9v1H7v-1H5z',
  save: 'M7 1h2v6h3V6h2v2h-2v2h-2v2H6v-2H4V8H2V6h2v1h3zM1 12h2v1h10v-1h2v3H1z',
  up: 'M7 3h2v2h2v2h2v2h2v2h-4V9H9V7H7v2H5v2H1V9h2V7h2V5h2z',
}
export function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 16 16" class="icon"><path fill="currentColor" fill-rule="evenodd" d="${paths[name]}"/></svg>`
}
export function setIcons(scope) {
  for (const el of scope.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon)
}
