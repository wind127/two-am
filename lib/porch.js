import { localDay } from './seasons.js'
import { available, visiblePost } from './social.js'

const DAY = 86_400_000
const TOPICS = [
  '今天有什么小事，值得给自己一颗星？',
  '如果窗外有一班夜车，你想坐到哪一站？',
  '此刻，你的窗外能听见什么？',
  '你想把今晚的第一声晚安，留给谁？',
  '如果明天可以慢一点，你想先做什么？',
  '哪一口宵夜让你想起了家？',
  '最近一次笑出声，是为了什么？',
  '今天有哪句话，你想再听一次？',
  '如果能把一个瞬间装进口袋，你会选哪一秒？',
  '哪一首歌，适合现在的夜色？',
  '你会给今天这页日记取什么名字？',
  '哪件小事，小时候很盼望，现在终于做到了？',
  '如果给今晚的月亮取个名字，你会叫它什么？',
  '最近你学会了什么没用却开心的本事？',
  '这一周，你最想谢谢自己什么？',
  '给今天第一次来这里的人留一句话吧。',
  '关灯之前，有什么事可以放心留到明天？',
  '如果能寄出一种气味，你想寄什么？',
  '今天有没有人，悄悄帮了你一下？',
  '这一刻最想带回家的风景是什么？',
  '如果夜晚有颜色，今晚会是什么颜色？',
]
const paths = new Set(['/api/porch/post', '/api/porch/pick', '/api/porch/thank', '/api/porch/read'])

// Keep an independent event sequence. A star and a reply to the same letter,
// even at the same millisecond, must never acknowledge each other. Triggers
// make each new notification atomic with its source without storing its text.
function openEchoes(db, RequestError) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS porch_echoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user TEXT NOT NULL REFERENCES rooms(owner),
      actor TEXT NOT NULL REFERENCES rooms(owner),
      kind TEXT NOT NULL CHECK(kind IN ('note','bottle','star','reply','lamp','radio')),
      target INTEGER NOT NULL,
      createdAt INTEGER NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      CHECK(user<>actor),
      UNIQUE(user,actor,kind,target)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS echo_queue ON porch_echoes(user,read,id DESC);

    CREATE TRIGGER IF NOT EXISTS porch_note AFTER INSERT ON notes BEGIN
      INSERT INTO porch_echoes(user,actor,kind,target,createdAt)
      SELECT r.owner,NEW.author,'note',NEW.id,NEW.createdAt FROM rooms r
      WHERE r.id=NEW.room AND r.owner<>NEW.author
        AND EXISTS (SELECT 1 FROM rooms WHERE owner=NEW.author);
    END;
    CREATE TRIGGER IF NOT EXISTS porch_delivery AFTER INSERT ON bottles
      WHEN NEW.recipient IS NOT NULL BEGIN
      INSERT INTO porch_echoes(user,actor,kind,target,createdAt)
      VALUES(NEW.recipient,NEW.sender,'bottle',NEW.id,NEW.changedAt);
    END;
    CREATE TRIGGER IF NOT EXISTS porch_reply AFTER UPDATE OF reply ON bottles
      WHEN OLD.reply IS NULL AND NEW.reply IS NOT NULL BEGIN
      INSERT INTO porch_echoes(user,actor,kind,target,createdAt)
      VALUES(NEW.sender,NEW.recipient,'reply',NEW.id,NEW.changedAt);
    END;
    CREATE TRIGGER IF NOT EXISTS porch_star AFTER UPDATE OF starred ON bottles
      WHEN OLD.starred=0 AND NEW.starred=1 BEGIN
      INSERT INTO porch_echoes(user,actor,kind,target,createdAt)
      VALUES(NEW.sender,NEW.recipient,'star',NEW.id,NEW.changedAt);
    END;
    CREATE TRIGGER IF NOT EXISTS porch_thanks AFTER UPDATE OF thankedAt ON porch_reads
      WHEN OLD.thankedAt IS NULL AND NEW.thankedAt IS NOT NULL BEGIN
      INSERT INTO porch_echoes(user,actor,kind,target,createdAt)
      SELECT author,NEW.reader,kind,id,NEW.thankedAt FROM porch_posts WHERE id=NEW.target;
    END;
  `)
  const visible = `
    e.user=$user AND e.createdAt<=$time
    AND NOT EXISTS (SELECT 1 FROM social_hidden WHERE kind='room' AND target=$room)
    AND ${available('e.actor')}
    AND NOT EXISTS (SELECT 1 FROM social_hidden h WHERE h.target=e.target AND
      h.kind=CASE WHEN e.kind IN ('star','reply') THEN 'bottle' ELSE e.kind END)
    AND (e.kind<>'note' OR EXISTS (SELECT 1 FROM notes WHERE id=e.target))`
  const count = db.prepare(`SELECT count(*) AS n FROM porch_echoes e WHERE e.read=0 AND ${visible}`)
  const list = db.prepare(`
    SELECT e.id,e.kind,e.createdAt,e.read FROM porch_echoes e
    WHERE ${visible} ORDER BY e.read ASC,e.id DESC LIMIT 50`)
  const mark = db.prepare(`
    UPDATE porch_echoes AS e SET read=1
    WHERE e.id IN (SELECT value FROM json_each($ids)) AND e.read=0 AND ${visible}`)
  return {
    count: (user, room, time) => count.get({ user, room, time }).n,
    list: (args) => list.all(args).map(({ read, ...event }) => ({ ...event, read: !!read })),
    mark(args, ids) {
      if (!Array.isArray(ids) || ids.length > 50 || ids.some((n) => !Number.isSafeInteger(n) || n < 1))
        throw new RequestError(400, '一次最多标记 50 条回音，请检查编号')
      mark.run({ ...args, ids: JSON.stringify(ids) })
    },
  }
}

export function openPorch(db, { RequestError, line, limit }) {
  // The night of a read is the reader's night. A lamp can outlive the night
  // when its author wrote it. It has exactly one reader over its lifetime.
  db.exec(`
    CREATE TABLE IF NOT EXISTS porch_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author TEXT NOT NULL REFERENCES rooms(owner),
      kind TEXT NOT NULL CHECK(kind IN ('lamp','radio')),
      night TEXT NOT NULL,
      text TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      UNIQUE(author,kind,night)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS porch_topic ON porch_posts(kind,night);
    CREATE INDEX IF NOT EXISTS porch_queue ON porch_posts(kind,createdAt);
    CREATE TABLE IF NOT EXISTS porch_reads (
      target INTEGER NOT NULL REFERENCES porch_posts(id),
      reader TEXT NOT NULL REFERENCES rooms(owner),
      kind TEXT NOT NULL CHECK(kind IN ('lamp','radio')),
      night TEXT NOT NULL,
      seq INTEGER NOT NULL,
      thankedAt INTEGER,
      PRIMARY KEY(reader,target)
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS porch_one_recipient ON porch_reads(target) WHERE kind='lamp';
    CREATE UNIQUE INDEX IF NOT EXISTS porch_one_lamp ON porch_reads(reader,night) WHERE kind='lamp';
    CREATE INDEX IF NOT EXISTS porch_latest ON porch_reads(reader,night,kind,seq DESC);
  `)
  const echo = openEchoes(db, RequestError)
  const mine = db.prepare(`
    SELECT id,text,EXISTS (SELECT 1 FROM social_hidden h WHERE h.kind=p.kind AND h.target=p.id) AS hidden
    FROM porch_posts p WHERE author=$user AND kind=$kind AND night=$night`)
  const submit = db.prepare(
    'INSERT INTO porch_posts(author,kind,night,text,createdAt) VALUES(?,?,?,?,?)'
  )
  const current = db.prepare(`
    SELECT p.id,p.text,r.thankedAt IS NOT NULL AS thanked
    FROM porch_reads r JOIN porch_posts p ON r.target=p.id
    WHERE r.reader=$user AND r.kind=$kind AND r.night=$night AND ${visiblePost}
    ORDER BY r.seq DESC LIMIT 1`)
  const latest = db.prepare(`
    SELECT seq FROM porch_reads WHERE reader=$user AND kind=$kind AND night=$night
    ORDER BY seq DESC LIMIT 1`)
  const light = db.prepare(`
    SELECT p.id FROM porch_posts p
    WHERE p.kind='lamp' AND p.author<>$user AND p.createdAt>$since AND p.createdAt<=$time
      AND NOT EXISTS (SELECT 1 FROM porch_reads r WHERE r.kind='lamp' AND r.target=p.id)
      AND ${visiblePost}
    ORDER BY p.createdAt,p.id LIMIT 1`)
  const dial = db.prepare(`
    SELECT p.id FROM porch_posts p LEFT JOIN porch_reads r ON r.reader=$user AND r.target=p.id
    WHERE p.kind='radio' AND p.author<>$user AND p.night=$night AND ${visiblePost}
    ORDER BY r.seq IS NOT NULL,r.seq=$seq,random() LIMIT 1`)
  const receive = db.prepare(`
    INSERT INTO porch_reads(target,reader,kind,night,seq) VALUES(?,?,?,?,?)
    ON CONFLICT(reader,target) DO UPDATE SET seq=excluded.seq`)
  const listener = db.prepare(`
    SELECT p.author,r.thankedAt FROM porch_reads r JOIN porch_posts p ON p.id=r.target
    WHERE r.reader=$user AND r.target=$id AND r.kind=$kind AND r.night=$night AND ${visiblePost}`)
  const thank = db.prepare(`
    UPDATE porch_reads SET thankedAt=? WHERE reader=? AND target=? AND thankedAt IS NULL`)

  function publish(args, body, time) {
    const text = line(body.text, 1, 80, '文字')
    const existing = mine.get(args)
    if (existing) {
      if (existing.text === text && !existing.hidden) return
      throw new RequestError(409, '这一晚已经写过了，早上六点再来吧')
    }
    submit.run(args.user, args.kind, args.night, text, time)
  }

  function pick(args, time) {
    const { user, kind, night } = args
    const seq = latest.get(args)?.seq ?? 0
    if (kind === 'lamp' && seq) return
    if (kind === 'radio') limit('dial:' + user, time, 60_000, 30)
    const post =
      kind === 'lamp'
        ? light.get({ user, time, since: time - 7 * DAY })
        : dial.get({ user, night, seq })
    if (!post) return
    receive.run(post.id, user, kind, night, seq + 1)
    return post.id
  }

  function appreciate(args, id, time) {
    if (!Number.isSafeInteger(id) || id < 1) throw new RequestError(400, '编号有误')
    const item = listener.get({ ...args, id })
    if (!item) throw new RequestError(404, '找不到这段文字')
    if (item.thankedAt !== null) return
    limit('thank:' + args.user, time, 3_600_000, 40)
    if (thank.run(time, args.user, id).changes) return item.author
  }

  function handle({ method, path, body, query, user, me, time, restricted, record, responded }) {
    const get = method === 'GET'
    if (get ? path !== '/api/porch' : method !== 'POST' || !paths.has(path)) return
    const night = localDay(time - 6 * 3_600_000)
    const topic = TOPICS[Math.floor(Date.parse(night) / DAY) % TOPICS.length]
    const state = {
      night, topic, lamp: null, radio: null, mine: { lamp: null, radio: null }, echoes: [], unread: 0,
    }
    const expected = get ? query.get('expectedId') : body.expectedId
    if (get && expected === null) return state
    if (!me && expected == null) throw new RequestError(403, '请先点亮自己的房间')
    if (!me || expected !== (get ? String(me.id) : me.id))
      throw new RequestError(409, '入住身份已变化，请重新打开')
    if (restricted) throw new RequestError(403, '该房间已暂停互动')
    const inbox = { user, room: me.id, time }
    if (!get) {
      if (body.night !== night) throw new RequestError(409, '早上六点已换夜，请重新打开')
      const { kind } = body
      if (path !== '/api/porch/read' && kind !== 'lamp' && kind !== 'radio')
        throw new RequestError(400, '内容类型有误')
      const args = { user, kind, night }
      let recipient, picked
      db.exec('BEGIN IMMEDIATE')
      try {
        if (path === '/api/porch/post') publish(args, body, time)
        if (path === '/api/porch/pick') picked = pick(args, time)
        if (path === '/api/porch/thank') recipient = appreciate(args, body.id, time)
        if (path === '/api/porch/read') echo.mark(inbox, body.ids)
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
      if (recipient || (picked && kind === 'lamp')) record('interact')
      if (recipient) responded?.(recipient)
    }
    for (const kind of ['lamp', 'radio']) {
      const args = { user, kind, night }
      const own = mine.get(args)
      if (own && !own.hidden) state.mine[kind] = { id: own.id, text: own.text }
      const post = current.get(args)
      if (post) state[kind] = { id: post.id, text: post.text, thanked: !!post.thanked }
    }
    state.echoes = echo.list(inbox)
    state.unread = echo.count(user, me.id, time)
    return state
  }

  return { handle, count: echo.count }
}
