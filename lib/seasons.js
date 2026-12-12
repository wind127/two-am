// A fictional sky shared by everyone in the apartment, independent of location.
const skies = [
  'clear',
  'rain',
  'clear',
  'meteor',
  'snow',
  'clear',
  'storm',
  'clear',
  'rain',
  'meteor',
  'clear',
]
const period = 3 * 60 * 60 * 1000
const offset = 8 * 60 * 60 * 1000
export function localDay(time) {
  return new Date(time + offset).toISOString().slice(0, 10)
}
export function forecast(time) {
  const slot = Math.floor((time + offset) / period)
  const index = ((slot % skies.length) + skies.length) % skies.length
  return {
    weather: skies[index],
    nextWeather: skies[(index + 1) % skies.length],
    changesAt: (slot + 1) * period - offset,
  }
}
export function growthLedger(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS room_days (
    room INTEGER NOT NULL REFERENCES rooms(id),
    day TEXT NOT NULL,
    PRIMARY KEY(room, day)
  ) STRICT`)
  const stamp = db.prepare('INSERT OR IGNORE INTO room_days(room, day) VALUES(?, ?)')
  const count = db.prepare('SELECT count(*) AS days, max(day) AS lastDay FROM room_days WHERE room=?')
  return {
    visit(id, time) {
      stamp.run(id, localDay(time))
    },
    status(id) {
      return count.get(id)
    },
  }
}
