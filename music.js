// Three original miniatures. Schedule short phrases instead of starting a loop
// in the background. AudioContext is created only by an explicit click.
import { t } from './i18n.js'

export const songs = () => t(
  ['安静', '街灯慢慢亮', '月球漫步', '末班电车'],
  ['Silence', 'Streetlights', 'Moonwalk', 'Last Train'],
)
const tunes = [
  null,
  {
    beat: 0.44,
    bass: [48, 45, 41, 43],
    melody: [
      72, 76, 79, 83, 0, 79, 76, 0, 69, 72, 76, 79, 81, 0, 76, 0, 69, 72, 76, 79, 0, 76, 72, 0, 67, 71, 74,
      79, 0, 74, 76, 0,
    ],
  },
  {
    beat: 0.34,
    bass: [46, 48, 43, 41],
    melody: [
      74, 0, 72, 0, 77, 74, 0, 70, 75, 0, 72, 0, 79, 75, 0, 72, 74, 0, 70, 0, 77, 74, 0, 70, 69, 0, 72, 0,
      77, 79, 0, 72,
    ],
  },
  {
    beat: 0.51,
    bass: [45, 41, 48, 43],
    melody: [
      76, 0, 0, 72, 0, 71, 69, 0, 72, 0, 0, 69, 0, 67, 64, 0, 67, 0, 0, 64, 0, 67, 72, 0, 71, 0, 0, 67, 0,
      71, 74, 0,
    ],
  },
]
let context,
  timer,
  master,
  player,
  generation = 0
export let current = 0

// Some WebKit builds support PCM audio, but lack Web Audio. Render one loop
// to an in-memory mono WAV, folding release tails over the loop boundary.
export function renderLoop(song) {
  const { beat, bass, melody } = tunes[song]
  const rate = 22050,
    size = Math.round(rate * beat * melody.length)
  const samples = new Float32Array(size)
  function tone(start, note, length, vol) {
    const pitch = 2 * Math.PI * 440 * 2 ** ((note - 69) / 12)
    const first = Math.round(start * rate * beat)
    for (let i = 0; i < rate * length * beat; i++) {
      const t = i / rate
      const env = Math.min(1, t / 0.035) * Math.exp((-8 * t) / (beat * length))
      samples[(first + i) % size] += vol * env * Math.sin(t * pitch)
    }
  }
  melody.forEach((n, i) => {
    if (i % 4 === 0) tone(i, bass[Math.floor(i / 8)] + (i % 8 ? 7 : 0), 6, 0.21)
    if (n) {
      tone(i, n, 4, 0.19)
      tone(i + 0.75, n + 12, 2, 0.034)
    }
  })
  const bytes = new ArrayBuffer(44 + size * 2),
    view = new DataView(bytes)
  const tag = (offset, s) => new Uint8Array(bytes, offset, s.length).set(new TextEncoder().encode(s))
  const u32 = (at, value) => view.setUint32(at, value, true)
  tag(0, 'RIFF')
  u32(4, 36 + size * 2)
  tag(8, 'WAVEfmt ')
  u32(16, 16)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  u32(24, rate)
  u32(28, rate * 2)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  tag(36, 'data')
  u32(40, size * 2)
  samples.forEach((v, i) => view.setInt16(44 + 2 * i, Math.round(v * 8600), true))
  return new Uint8Array(bytes)
}

export async function play(song) {
  const request = ++generation
  clearInterval(timer)
  if (player) {
    player.pause()
    player = null
  }
  if (master) {
    const old = master
    old.gain.setTargetAtTime(0, context.currentTime, 0.04)
    setTimeout(() => old.disconnect(), 300)
  }
  current = 0
  if (!song) return
  const AudioEngine = window.AudioContext || window.webkitAudioContext
  if (!AudioEngine) {
    player = new Audio('./radio/' + song + '.wav')
    player.loop = true
    await player.play()
    if (request === generation) current = song
    return
  }
  context ||= new AudioEngine()
  await context.resume()
  if (request !== generation) return
  current = song
  const { beat, bass, melody } = tunes[song]
  master = context.createGain()
  master.gain.value = 0.26
  master.connect(context.destination)
  function key(note, at, length, volume, type) {
    const osc = context.createOscillator()
    const gain = context.createGain()
    osc.type = type
    osc.frequency.value = 440 * 2 ** ((note - 69) / 12)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.linearRampToValueAtTime(volume, at + 0.035)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    osc.connect(gain).connect(master)
    osc.start(at)
    osc.stop(at + length + 0.02)
  }
  let step = 0,
    at = context.currentTime + 0.02
  function schedule() {
    at = Math.max(context.currentTime, at)
    while (at < context.currentTime + 0.4) {
      const note = melody[step]
      if (step % 4 === 0) key(bass[Math.floor(step / 8)] + (step % 8 ? 7 : 0), at, beat * 6, 0.21, 'sine')
      if (note) {
        key(note, at, beat * 4, 0.19, 'triangle')
        key(note + 12, at + beat * 0.75, beat * 2, 0.034, 'sine')
      }
      at += beat
      step = (step + 1) % melody.length
    }
  }
  schedule()
  timer = setInterval(schedule, 150)
}
