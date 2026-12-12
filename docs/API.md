# 夜楼服务端

前端和 API 由同一个 Node 进程提供。使用 Node 22.17.1 测试，运行时只需要 Node 内置模块。在项目根目录执行以下命令。

~~~sh
node server.js
~~~

默认入口为 http://127.0.0.1:3000/ 。Node 22 的内置 SQLite 可能打印实验性功能提示。

| 环境变量 | 默认值 | 用法 |
| --- | --- | --- |
| HOST | 127.0.0.1 | 容器内如需对外监听可设为 0.0.0.0 |
| PORT | 3000 | HTTP 监听端口 |
| DATA_DIR | ./data | 需要持久化的私有可写目录，不能置于 public 下 |
| PUBLIC_ORIGIN | 空 | 反代部署填写对外源，例如 https://night.example.org 。启用 HTTPS 后浏览器的身份 Cookie 加上 Secure |
| TRUST_PROXY | 关闭 | 仅当服务端口只能由可信反向代理访问，且代理会覆盖 X-Real-IP 时设为 1 |
| METRICS | 1 | 设为 0 停止新统计事件，保留正常成长 |
| BACKUP_DIR | 空 | 非空时启动及定时进行在线备份。Compose 默认指向卷内 db/backups |
| BACKUP_INTERVAL_HOURS | 24 | 自动备份间隔，1 至 168 的整数 |

生产部署要使用单个常驻进程、HTTPS 和受访问控制的持久卷。反向代理请保留 Host，按对外地址设置 PUBLIC_ORIGIN，关闭 API 缓存，可按需开启文本压缩。没有启用可信代理时，来自同一代理的请求共用地址限额。SQLite 文件名为 two-am.sqlite，采用 WAL 模式。备份时使用 SQLite 的备份工具，或正常停服后备份整个数据目录。仅托管静态文件不能运行共享社区。

## 身份与公开范围

- 首次同源 API 请求设置名为 twoam 的随机 256 位 Cookie，带 HttpOnly、SameSite=Strict、Path=/，有效期一年。数据库记录其 SHA-256 摘要。请在首次读到状态且浏览器保存 Cookie 后再并发写入。
- 一个浏览器身份只能持有一间房。清除 Cookie、换设备、无痕窗口结束或密钥过期会失去对原房间的编辑权。当前没有账号、跨设备同步或找回通道。昵称可重复。
- 房间昵称、心情、布置、亮灯状态、敲窗计数和留言公开可读。每日场景会存档当时的公开房间资料，不含留言、请求地址或身份摘要。请勿提交敏感信息。编辑房间不追溯更改历史全景。
- 数据库持久保留房间、未移除的留言和全景。每个页面的在线状态及限流计数仅存于进程内存。服务重启后真实房间会在收到心跳时重新亮灯。公开运营前需要自行安排内容审核、举报与数据清理流程。

## 请求约定

所有路径相对于同一个站点。成功响应为 HTTP 200 和 JSON 对象。POST 需要 Content-Type 为 application/json，正文为不超过 4096 字节的 UTF-8 JSON 对象。浏览器写请求须同源。返回文本按纯文本展示，前端应使用 textContent 等安全接口。错误响应格式为 {"error":"中文提示"}。

| 请求 | 参数 | 返回 |
| --- | --- | --- |
| GET /healthz | 无 | ok，仅检查进程响应，不发 Cookie |
| GET /api/state | 无 | rooms、me、online、snapshot、inbox、bottles、restricted、growth、weather、nextWeather、changesAt |
| POST /api/event | event 仅接受 visit 或 share | 前台访问返回 growth，分享返回 ok |
| POST /api/room | 下方列出的全部房间资料，可附 tabId | id |
| POST /api/presence | tabId 字符串、online 布尔值 | ok |
| POST /api/knock | id 正整数房号 | knocks 累计次数 |
| GET /api/notes?id=19 | 可追加 before 指定更早的留言，例如 &before=82 | notes 数组 |
| POST /api/notes | id 正整数房号、text 为 1 至 80 字 | id 留言编号 |
| DELETE /api/notes/82 | 路径末尾为留言编号 | ok |
| GET /api/snapshot | 可追加 ?date=2026-12-12，省略时取最近一次 | rooms、online、date、capturedAt，新合影另含 weather |

漂流瓶、举报、屏蔽和解除屏蔽的接口见[社区管理](MODERATION.md#接口速查)。`bottles` 是本人的未读信件数。`restricted` 是当前房间是否已被暂停互动。屏蔽和审核限制在读取时应用，也适用于历史合影。

`weather` 与 `nextWeather` 是当前及下一时段的公共天气，可取 clear、rain、snow、storm、meteor。`changesAt` 为下次变化的 Unix 毫秒时间戳。天气由服务器模拟，每三小时更换。

另有三个公开音轨 /radio/1.wav 到 /radio/3.wav。服务器按需合成并缓存音频，支持指定起点的单段字节请求。前端优先使用 Web Audio。

### 入住与布置

站内表单另外提交 expectedId 作为并发写入条件。首次入住传 null，更新时传既有房间 ID 及 before（打开编辑器时的完整房间对象）。如果请求未带有效格式的身份 Cookie、房间已经改变归属或资料被别的标签修改，服务返回 409。直接调用 API 且省略 expectedId 时按 Cookie 新建或覆盖本人的资料。inbox 只返回本房间最新一条由他人留下的便签 ID，无便签时为 0。

~~~json
{
  "name": "七月",
  "message": "刚给猫换了水",
  "theme": 5,
  "layout": 2,
  "activity": 4,
  "pet": 3,
  "decor": 3,
  "avatar": 3,
  "music": 3,
  "tabId": "page-1"
}
~~~

name 为 1 至 12 字，message 为 0 至 48 字。长度按去掉首尾空白后的 Unicode 码点计数。连续的换行符和制表符替换为一个空格。数字选项均以 0 为最小值，上例给出了首次入住时每个选项的最大值。服务端根据 Cookie 决定创建或更新，客户端不能指定房号、覆盖敲窗次数或修改其他人。

`growth` 在未入住时为 null，入住后包含累计到访天数 `days`、末次到访日 `lastDay`。新入住记为第 1 天，旧住户从升级后首次前台访问算起。前台访问触发 visit，服务端按北京时间日期去重。第 2、3、7 天起可分别提交 decor 值 4、5、6，提前使用返回 403。客户端不能指定日期、天数或其他统计事件。详见[统计口径](METRICS.md)。

GET /api/state 中的 rooms 按房号升序返回，每个对象含上例中除 tabId 外的字段，另外含 id、demo、lit、knocks。房间 1 至 18 是预置示例，真实房间从 19 开始。me 为当前房号，尚未入住时为 null。online 为亮灯的真实房间数，示例、同一身份的重复标签页和访客不额外计数。snapshot 为最近的北京时间全景日期 YYYY-MM-DD，无记录时为 null。

### 心跳、敲窗与便签

- tabId 由页面生成，每个标签页不同，长度 1 至 80，允许英文字母、数字、下划线和连字符。入住即亮灯，省略 tabId 时首次心跳或离开会替换初始状态。建议每 10 秒发送 online=true，离开或关灯时发送 online=false。30 秒内有任一页面仍活跃，房间就亮着。编辑资料不会自动点灯。
- 所有访客都能敲窗和留言，示例房间也能收到。未入住房客留言的署名为「夜游客」。已有房间时使用发表当刻的昵称。每页最多 50 条，按编号从新到旧返回，取本页最小编号作为下一页的 before。每条包含 id、name、text、createdAt、canDelete。时间戳为 Unix 毫秒。仅留言作者或该房间的房主可以移除留言。
- 北京时间 02:00 这一分钟内，后台每 10 秒检查一次，API 请求也会触发检查。当天第一次检查时将公开场景写入 SQLite，capturedAt 为实际采样的 Unix 毫秒时间。整分钟停服会跳过当天，页面可继续读取以往全景。

### 限额与失败处理

| 维度 | 限额 |
| --- | --- |
| 同一访客、同一房间 | 每 5 秒一次敲窗，每 3 秒一条便签 |
| 每个来源地址 | 每小时新建 30 间房，每分钟 300 次非心跳写请求 |
| 每个身份 | 每分钟 60 次非心跳写请求，另计每分钟 240 次心跳，最多 40 个同时活跃的页面 |

HTTP 400 表示字段或格式不符，403 表示权限不足或跨站写入，404 表示资源不存在，413 表示正文过大，415 表示媒体类型不符，429 表示需要等待。500 表示服务端发生异常。未有任何全景时，读取全景接口返回 404。

## 回归与负载

~~~sh
node --test test/server.test.js test/server-load.test.js
~~~

测试启动临时回环 HTTP 服务，使用内存 SQLite。覆盖多访客身份隔离、多标签页与超时、清晨快照和错过采样、留言权限、限流、无效输入、静态文件边界、服务进程连接重建与并发请求。重建测试保留同一份内存数据库，并重新打开服务连接。

负载用例创建 200 个独立住户身份和 18 个示例房间。20 个预热请求之后，以并发 20 连续读取 10 批状态。每次检查房主、房间总数和在线数，输出端到端 p50、p95、最大值，要求 p95 小于 1 秒。时延包括本地 HTTP 往返和 JSON 解析。测试固定时钟，不包含公网、磁盘写入、反代和持续高频心跳的开销。
