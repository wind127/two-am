import { isEnglish } from './i18n.js'

// Only API errors pass through this table. Messages, names and other resident text stay verbatim.
const messages = new Map([
  ['暂时连不上公寓，请检查网络再试', 'Can’t reach Two AM. Check your connection and try again.'],
  ['暂时无法完成，请稍后再试', 'Couldn’t do that just now. Please try again later.'],
  ['页面不存在', 'Page not found.'],
  ['请在本站操作', 'Please do this on the Two AM site.'],
  ['请使用 JSON 提交', 'Please submit the request as JSON.'],
  ['提交的内容过长', 'Your submission is too long.'],
  ['请求格式有误', 'Invalid request format.'],
  ['不支持这种请求', 'This request isn’t supported.'],
  ['请允许本站使用 Cookie，刷新后再入住', 'Allow cookies for this site, then refresh before moving in.'],
  ['夜楼暂时出了点问题，请稍后重试', 'Something went wrong at Two AM. Please try again later.'],
  ['输入有误，请检查后重试', 'Check your input and try again.'],
  ['请去除特殊控制字符', 'Please remove any special control characters.'],
  ['房间配置有误', 'Invalid room settings.'],
  ['无效的页面标识', 'Invalid page ID.'],
  ['编号有误', 'Invalid ID.'],
  ['日期有误', 'Invalid date.'],
  ['先歇一会儿，再试一次吧', 'Take a short break and try again.'],
  ['同时打开的窗口过多', 'Too many windows are open.'],
  ['没有找到这个房间', 'Room not found.'],
  ['这扇窗暂时无法访问', 'This window is unavailable right now.'],
  ['入住身份已变化，请重新打开漂流瓶', 'Your room has changed. Open Bottles again.'],
  ['这天没有两点观察', 'There’s no 2 AM Recap for this date.'],
  ['这天还没有全景', 'There’s no Group Photo for this date yet.'],
  ['请先住进一间房', 'Move into a room first.'],
  ['未知事件', 'Unknown event.'],
  ['这件陈设还没解锁', 'You haven’t unlocked this decoration yet.'],
  ['房间已经变化，请重新打开布置页面', 'Your room has changed. Reopen the room editor.'],
  ['该房间已暂停互动', 'Interactions are paused for this room.'],
  ['请先点亮自己的房间', 'Light up your room first.'],
  ['留言已不存在', 'This note is no longer available.'],
  ['只有作者或房主能移除留言', 'Only the author or room owner can remove a note.'],
  ['没有找到这个接口', 'API endpoint not found.'],

  ['该房间已暂停公开互动', 'Public interactions are paused for this room.'],
  ['请选择一种心情', 'Choose a mood.'],
  ['这封信暂时无法验证，请稍后重试', 'We can’t verify this letter right now. Try again later.'],
  ['请选择 7 天、30 天或 365 天', 'Choose 7, 30 or 365 days.'],
  ['请求编号无效', 'Invalid request ID.'],
  ['信件格式有误', 'Invalid letter format.'],
  ['请写下 1 至 500 字', 'Write between 1 and 500 characters.'],
  ['重复的请求编号，请确认上次寄信结果', 'Duplicate request. Check whether your last letter went through.'],
  ['今天已寄出 3 封，明天再来吧', 'You’ve sent 3 letters today. Come back tomorrow.'],
  ['还有 30 封未拆的信，先等它们抵达吧', 'You have 30 unopened letters. Wait for them to arrive first.'],
  ['入住身份已变化，请重新打开', 'Your room has changed. Please reopen this view.'],
  ['暂时无法打开私人信箱', 'Your private mailbox is unavailable right now.'],
  ['信件编号有误', 'Invalid letter ID.'],
  ['没有这封信', 'Letter not found.'],
  ['还没到拆信时间', 'It’s too early to open this letter.'],

  ['找不到可操作的内容', 'This content is no longer available.'],
  ['内容类型有误', 'Invalid content type.'],
  ['先点亮一间房，再交换漂流瓶', 'Light up your room first to exchange bottles.'],
  ['房间暂停互动，请联系管理员', 'Interactions are paused for this room. Contact the administrator.'],
  ['今天已寄出 10 封，明天再来吧', 'You’ve sent 10 bottles today. Come back tomorrow.'],
  ['这封信已经回复过了', 'You’ve already replied to this letter.'],
  ['你已经送过一颗星星了', 'You’ve already sent a star.'],
  ['一次最多标记 50 封', 'You can mark up to 50 letters at a time.'],
  ['请提供对应的信件编号和版本', 'Please provide each letter’s ID and version.'],
  ['信件版本有误', 'Invalid letter version.'],
  ['一次最多标记 50 条回音，请检查编号', 'Check the IDs. You can mark up to 50 echoes at a time.'],
  ['这一晚已经写过了，早上六点再来吧', 'You’ve already written tonight. Come back at 6 AM Beijing time.'],
  ['找不到这段文字', 'This message is no longer available.'],
  ['早上六点已换夜，请重新打开', 'A new night began at 6 AM Beijing time. Please reopen this view.'],

  // Solo Preview
  ['试住操作无效', 'Invalid preview action.'],
  ['这一晚已经写过了', 'You’ve already written tonight.'],
  ['找不到这段示例文字', 'Sample message not found.'],
  ['还没到拆信时间，试试推进一天', 'It’s too early to open this letter. Try skipping ahead a day.'],
  ['请选择拆信时间', 'Choose when to open your letter.'],
  ['这封信已封好', 'This letter is already sealed.'],
  ['还有 30 封未拆的信', 'You have 30 unopened letters.'],
  ['没找到这封来信', 'Incoming letter not found.'],
  ['已经送过星星了', 'You’ve already sent a star.'],
  ['已经回复过了', 'You’ve already replied.'],
  ['仅可在本页处理演示邻居的内容', 'This only works for sample neighbors on this page.'],
  ['试住身份已变化', 'Your preview session has changed.'],
  ['这天还没有合影，试试推进一天', 'No Group Photo yet. Try skipping ahead a day.'],
  ['未找到屏蔽记录', 'Block record not found.'],
  ['无法移除这张便签', 'This note can’t be removed.'],
  ['单人试住不支持此操作', 'This action isn’t available in Solo Preview.'],
])

const fields = {
  昵称: 'Nickname',
  心情: 'Mood',
  留言: 'Note',
  文字: 'Message',
  漂流瓶: 'Bottle message',
  回信: 'Reply',
  举报原因: 'Report reason',
}

export function localizeError(message) {
  if (!isEnglish() || typeof message !== 'string') return message
  const range = message.match(/^(.+?)长度需为 (\d+) 至 (\d+) 字$/)
  if (range && Object.hasOwn(fields, range[1]))
    return `${fields[range[1]]} must be between ${range[2]} and ${range[3]} characters long.`
  const limit = message.match(/^请检查文字长度，最多 (\d+) 字$/)
  if (limit) return `Check your text. The limit is ${limit[1]} characters.`
  return messages.get(message) ?? message
}
