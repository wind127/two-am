// All names used for internal joins are opaque owner keys. Only return explicit,
// public projections below; in particular a bottle never reveals a room number.
const DAY = 86_400_000
const SHANGHAI = 8 * 60 * 60 * 1000
const SOURCES = { room: '房间', note: '便签', bottle: '漂流瓶', lamp: '留灯', radio: '午夜电台' }

// Only fixed SQL aliases ever enter these snippets. Apply filtering *before*
// LIMIT and unread calculations so invisible items never crowd out visible ones.
export const available = (owner) => `
  NOT EXISTS (SELECT 1 FROM social_blocks
    WHERE (blocker=$user AND blocked=${owner}) OR (blocked=$user AND blocker=${owner}))
  AND NOT EXISTS (SELECT 1 FROM rooms AS hr
    JOIN social_hidden AS h ON h.kind='room' AND h.target=hr.id WHERE hr.owner=${owner})`

export const visiblePost = `
  NOT EXISTS (SELECT 1 FROM social_hidden WHERE kind=p.kind AND target=p.id)
  AND ${available('p.author')}`

function openReports(db) {
  // SQLite cannot widen the v3 CHECK in place. Replace the table atomically,
  // preserving even skipped IDs from old duplicate reports.
  db.exec('BEGIN IMMEDIATE')
  try {
    const table = db.prepare("SELECT sql FROM sqlite_schema WHERE name='social_reports'").get()
    const upgrade = table && !table.sql.includes("'lamp'")
    if (upgrade) db.exec('ALTER TABLE social_reports RENAME TO social_reports_v3')
    db.exec(`
      CREATE TABLE IF NOT EXISTS social_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL CHECK(kind IN ('room','note','bottle','lamp','radio')),
        target INTEGER NOT NULL,
        reporter TEXT NOT NULL,
        reason TEXT NOT NULL,
        createdAt INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','hidden','dismissed','restored')),
        reviewedAt INTEGER
      ) STRICT;
    `)
    if (upgrade) {
      db.exec(`
        INSERT INTO social_reports SELECT * FROM social_reports_v3;
        UPDATE sqlite_sequence SET seq=max(seq,coalesce(
          (SELECT seq FROM sqlite_sequence WHERE name='social_reports_v3'),0))
        WHERE name='social_reports';
      `)
      const missing = db.prepare('SELECT * FROM social_reports_v3 EXCEPT SELECT * FROM social_reports')
      if (missing.get()) throw new Error('原有举报未完整迁移')
      db.exec('DROP TABLE social_reports_v3')
    }
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS reports_pending ON social_reports(kind,target,reporter)
      WHERE status='pending'`)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function openSocial(db, { RequestError, line, limit }) {
  openReports(db)
  db.exec(`
    CREATE TABLE IF NOT EXISTS bottles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender TEXT NOT NULL REFERENCES rooms(owner),
      recipient TEXT REFERENCES rooms(owner),
      text TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      changedAt INTEGER NOT NULL,
      reply TEXT,
      starred INTEGER NOT NULL DEFAULT 0,
      recipientUnread INTEGER NOT NULL DEFAULT 1,
      senderUnread INTEGER NOT NULL DEFAULT 0,
      CHECK(sender <> recipient)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS bottle_sender ON bottles(sender, createdAt DESC);
    CREATE INDEX IF NOT EXISTS bottle_recipient ON bottles(recipient, changedAt DESC);
    CREATE INDEX IF NOT EXISTS bottle_pending ON bottles(id) WHERE recipient IS NULL;

    CREATE TABLE IF NOT EXISTS social_blocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      blocker TEXT NOT NULL,
      blocked TEXT NOT NULL,
      kind TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      UNIQUE(blocker, blocked), CHECK(blocker <> blocked)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS blocks_inverse ON social_blocks(blocked, blocker);
    CREATE TABLE IF NOT EXISTS social_hidden (
      kind TEXT NOT NULL,
      target INTEGER NOT NULL,
      PRIMARY KEY(kind, target)
    ) STRICT;
  `)

  const visibleNote = (author, id) => `
    NOT EXISTS (SELECT 1 FROM social_hidden WHERE kind='note' AND target=${id})
    AND ${available(author)}`
  const visibleBottle = `
    NOT EXISTS (SELECT 1 FROM social_hidden WHERE kind='bottle' AND target=b.id)
    AND ${available('b.sender')} AND ${available('b.recipient')}`
  const visibleUser = db.prepare(`SELECT ${available('$other')} AS ok`)
  const hidden = db.prepare(`
    SELECT target AS id FROM social_hidden WHERE kind='room'
    UNION SELECT id FROM rooms WHERE owner IN (
      SELECT blocked FROM social_blocks WHERE blocker=$user
      UNION SELECT blocker FROM social_blocks WHERE blocked=$user
    )`)
  const noteVisible = db.prepare(`SELECT ${visibleNote('$author', '$id')} AS ok`)
  const noteList = db.prepare(`
    SELECT n.id,n.name,n.text,n.createdAt,n.author FROM notes n
    WHERE n.room=$room AND n.id<$before AND ${visibleNote('n.author', 'n.id')}
    ORDER BY n.id DESC LIMIT 50`)
  const inboxItem = db.prepare(`
    SELECT n.id FROM notes n
    WHERE n.room=$room AND n.author<>$user AND ${visibleNote('n.author', 'n.id')}
    ORDER BY n.id DESC LIMIT 1`)
  const hiddenRooms = (user) => new Set(hidden.all({ user }).map((row) => row.id))
  const canSeeNote = (user, author, id) => !!noteVisible.get({ user, author, id }).ok
  const notes = (user, id, before, owner) =>
    noteList
      .all({ user, room: id, before: before ?? Number.MAX_SAFE_INTEGER })
      .map(({ author, ...note }) => ({
        ...note,
        canDelete: user === owner || user === author,
        own: user === author,
      }))
  const inbox = (user, id) => inboxItem.get({ user, room: id })?.id ?? 0

  const countUnread = db.prepare(`
    SELECT count(*) AS n FROM bottles b
    WHERE ((b.sender=$user AND b.senderUnread=1) OR (b.recipient=$user AND b.recipientUnread=1))
      AND ${visibleBottle}`)
  const unread = (user) => countUnread.get({ user }).n
  // These three transitions are irreversible and each can happen only once.
  // Unlike timestamps, this revision cannot collide on two events in the same millisecond.
  const revision = '(b.recipient IS NOT NULL) + 2*b.starred + 4*(b.reply IS NOT NULL)'
  const listBottles = (direction) =>
    db.prepare(`
    SELECT id,text,createdAt,reply,starred,${direction}Unread AS unread,recipient IS NOT NULL AS delivered,
           ${revision} AS version
    FROM bottles b WHERE b.${direction}=$user AND ${visibleBottle}
    ORDER BY ${direction}Unread DESC,changedAt DESC,id DESC LIMIT 50`)
  const received = listBottles('recipient')
  const sent = listBottles('sender')
  const tally = db.prepare('SELECT count(*) AS n FROM bottles WHERE sender=? AND createdAt>=?')
  const lucky = db.prepare(`
    SELECT r.owner FROM rooms r JOIN json_each($live) l ON r.id=l.value
    WHERE r.owner IS NOT NULL AND r.owner<>$user AND ${available('r.owner')}
    ORDER BY random() LIMIT 1`)
  const send = db.prepare(
    'INSERT INTO bottles(sender,recipient,text,createdAt,changedAt) VALUES(?,?,?,?,?)'
  )
  const pick = db.prepare(`
    UPDATE bottles SET recipient=$user, changedAt=$time
    WHERE recipient IS NULL AND id=(
      SELECT b.id FROM bottles b WHERE b.recipient IS NULL AND b.sender<>$user AND ${visibleBottle}
      ORDER BY b.id LIMIT 1
    ) RETURNING id`)
  const participant = db.prepare(`
    SELECT b.sender,b.recipient,b.reply,b.starred FROM bottles b
    WHERE b.id=$id AND (b.sender=$user OR b.recipient=$user) AND ${visibleBottle}`)
  const updateReply = db.prepare(`
    UPDATE bottles SET reply=?,recipientUnread=0,senderUnread=1,changedAt=?
    WHERE id=? AND recipient=? AND reply IS NULL`)
  const updateStar = db.prepare(`
    UPDATE bottles SET starred=1,recipientUnread=0,senderUnread=1,changedAt=?
    WHERE id=? AND recipient=? AND starred=0`)
  const markRead = db.prepare(`
    UPDATE bottles AS b SET senderUnread=CASE WHEN sender=$user THEN 0 ELSE senderUnread END,
      recipientUnread=CASE WHEN recipient=$user THEN 0 ELSE recipientUnread END
    WHERE ((b.sender=$user AND b.senderUnread=1) OR (b.recipient=$user AND b.recipientUnread=1))
      AND ($filter IS NULL OR b.id IN (SELECT value FROM json_each($filter)))
      AND ($versions IS NULL OR EXISTS (
        SELECT 1 FROM json_each($versions) v
        WHERE v.key=CAST(b.id AS TEXT) AND v.value=(${revision})
      ))
      AND ${visibleBottle}`)

  const roomById = db.prepare('SELECT owner FROM rooms WHERE id=?')
  const noteById = db.prepare('SELECT author,room FROM notes WHERE id=?')
  const addReport = db.prepare(`
    INSERT OR IGNORE INTO social_reports (kind,target,reporter,reason,createdAt) VALUES(?,?,?,?,?)`)
  const addBlock = db.prepare(`
    INSERT OR IGNORE INTO social_blocks (blocker,blocked,kind,createdAt) VALUES(?,?,?,?)`)
  const blocks = db.prepare('SELECT id,kind,createdAt FROM social_blocks WHERE blocker=? ORDER BY id DESC')
  const unblock = db.prepare('DELETE FROM social_blocks WHERE blocker=? AND id=?')

  function requireId(id) {
    if (!Number.isSafeInteger(id) || id <= 0) throw new RequestError(400, '编号有误')
    return id
  }
  function notFound() {
    throw new RequestError(404, '找不到可操作的内容')
  }

  // Resolve the author server-side. In particular, possession of a guessed
  // bottle ID conveys no rights to review, block or report either participant.
  function peer(user, kind, id) {
    requireId(id)
    let other
    if (kind === 'room') {
      if (!hiddenRooms(user).has(id)) other = roomById.get(id)?.owner
    } else if (kind === 'note') {
      const note = noteById.get(id)
      if (note && !hiddenRooms(user).has(note.room) && canSeeNote(user, note.author, id))
        other = note.author
    } else if (kind === 'bottle') {
      const item = participant.get({ id, user })
      if (item?.recipient === user) other = item.sender
      else if (item?.reply) other = item.recipient
    } else if (kind === 'lamp' || kind === 'radio') {
      // A radio post is available to many residents, but only listeners
      // who actually drew it can report or block its anonymous author.
      other = db.prepare(`
        SELECT p.author FROM porch_posts p JOIN porch_reads r ON p.id=r.target
        WHERE r.reader=$user AND p.id=$id AND p.kind=$kind AND ${visiblePost}
      `).get({ user, id, kind })?.author
    } else throw new RequestError(400, '内容类型有误')
    if (!other || other === user) notFound()
    return other
  }

  function handle({ method, path, body, user, me, time, liveIds = [] }) {
    if (method === 'GET' && path === '/api/blocks') {
      return {
        blocks: blocks.all(user).map(({ id, kind, createdAt }) => {
          const stamp = new Date(createdAt + SHANGHAI).toISOString().slice(5, 16).replace('T', ' ')
          return { id, label: SOURCES[kind] + ' · ' + stamp }
        }),
      }
    }
    const bottle = path === '/api/bottles' || path.startsWith('/api/bottles/')
    const safety = ['/api/report', '/api/block', '/api/unblock'].includes(path)
    if (!(bottle || safety)) return
    if (method !== 'POST' && !(method === 'GET' && path === '/api/bottles')) return
    if (bottle && method === 'POST' && 'expectedId' in body && (!me || body.expectedId !== me.id)) {
      throw new RequestError(409, '入住身份已变化，请重新打开漂流瓶')
    }
    if (bottle && !me) throw new RequestError(403, '先点亮一间房，再交换漂流瓶')
    if (!visibleUser.get({ user, other: user }).ok)
      throw new RequestError(403, '房间暂停互动，请联系管理员')
    if (method === 'GET') {
      function display({ delivered, starred, unread, ...item }) {
        return { ...item, starred: !!starred, unread: !!unread }
      }
      return {
        received: received.all({ user }).map(display),
        sent: sent.all({ user }).map((item) => ({ ...display(item), delivered: !!item.delivered })),
        unread: unread(user),
      }
    }
    if (path === '/api/bottles') {
      const text = line(body.text, 1, 120, '漂流瓶')
      const start = Math.floor((time + SHANGHAI) / DAY) * DAY - SHANGHAI
      if (tally.get(user, start).n >= 10) throw new RequestError(429, '今天已寄出 10 封，明天再来吧')
      limit('send:' + user, time, 10_000)
      const recipient = lucky.get({ user, live: JSON.stringify(liveIds) })?.owner ?? null
      const id = send.run(user, recipient, text, time, time).lastInsertRowid
      return { id, delivered: !!recipient }
    }
    if (path === '/api/bottles/pick') {
      limit('pick:' + user, time, 2_000)
      return { id: pick.get({ user, time })?.id ?? null }
    }
    if (path === '/api/bottles/reply' || path === '/api/bottles/star') {
      const id = requireId(body.id)
      const item = participant.get({ user, id })
      if (item?.recipient !== user) notFound()
      if (path.endsWith('/reply')) {
        if (item.reply) throw new RequestError(409, '这封信已经回复过了')
        updateReply.run(line(body.text, 1, 120, '回信'), time, id, user)
      } else {
        if (item.starred) throw new RequestError(409, '你已经送过一颗星星了')
        updateStar.run(time, id, user)
      }
      return { ok: true }
    }
    if (path === '/api/bottles/read') {
      let filter = null
      if ('ids' in body) {
        if (!Array.isArray(body.ids) || body.ids.length > 50)
          throw new RequestError(400, '一次最多标记 50 封')
        filter = JSON.stringify(body.ids.map(requireId))
      }
      let versions = null
      if ('versions' in body) {
        const seen = body.versions
        if (!filter || !seen || typeof seen !== 'object' || Array.isArray(seen)) {
          throw new RequestError(400, '请提供对应的信件编号和版本')
        }
        const selected = Object.create(null)
        for (const id of body.ids) {
          const value = seen[id]
          if (!Object.hasOwn(seen, id) || !Number.isInteger(value) || value < 0 || value > 7) {
            throw new RequestError(400, '信件版本有误')
          }
          selected[id] = value
        }
        versions = JSON.stringify(selected)
      }
      markRead.run({ user, filter, versions })
      return versions === null ? { ok: true } : { ok: true, unread: unread(user) }
    }
    if (path === '/api/unblock') {
      if (!unblock.run(user, requireId(body.id)).changes) notFound()
      return { ok: true }
    }
    if (path === '/api/block' || path === '/api/report') {
      const { kind, id } = body
      if ((kind === 'lamp' || kind === 'radio') && (!me || body.expectedId !== me.id))
        throw new RequestError(409, '入住身份已变化，请重新打开')
      const other = peer(user, kind, id)
      if (path === '/api/block') addBlock.run(user, other, kind, time)
      else {
        const reason = body.reason === undefined ? '' : line(body.reason, 1, 80, '举报原因')
        limit('report:' + user, time, 3_600_000, 20)
        addReport.run(kind, id, user, reason, time)
      }
      return { ok: true }
    }
  }
  return { handle, unread, hiddenRooms, canSeeNote, notes, inbox }
}
