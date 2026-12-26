# 夜猫公寓 · 凌晨两点，还有谁没睡？

**想说句晚安，又怕把朋友吵醒。**

[English](README.md) · **简体中文** · **[在线单人试住](https://wind127.github.io/two-am/)** · [看 16 秒短片《留一盏灯》](docs/lights.mp4) · [一键部署](#一键部署) · [看手机版](docs/mobile.png) · [和朋友共用一栋楼](#让朋友一起入住)

![privacy](https://img.shields.io/badge/privacy-local--first-007f72?style=flat-square) [![demo](https://img.shields.io/badge/demo-Solo%20Preview-2b7a4b?style=flat-square)](https://wind127.github.io/two-am/) [![release](https://img.shields.io/badge/release-v4.0.0-3265bc?style=flat-square)](https://github.com/wind127/two-am/releases/tag/v4.0.0) ![stack](https://img.shields.io/badge/stack-Node.js%20%7C%20Docker-3265bc?style=flat-square) [![license](https://img.shields.io/badge/license-MIT-536579?style=flat-square)](LICENSE)

和朋友的作息总错开？给小群搭一栋像素公寓。睡前去屋顶留一盏灯，写句晚安。接下来七天里，只有一位邻居能读到这句话。明晚回来，看看「昨夜回音」里有没有一句谢谢。

<p align="center">
  <a href="docs/lights.mp4"><img width="74%" src="docs/apartment.png" alt="雨夜里几扇窗还亮着灯，点击查看夜猫公寓的接灯短片"></a>
  <a href="docs/lamp.png"><img width="21%" src="docs/lamp.png" alt="屋顶留灯与邻居接灯的手机画面，点击放大"></a>
</p>

图中住户、消息、日期和统计均为演示。[下载 MP4](https://github.com/wind127/two-am/raw/refs/heads/main/docs/lights.mp4) 可在本地观看这个虚构的接灯故事。

## 一键部署

**一键部署 Prompt** · 复制给本机 AI 助手

```text
按 https://github.com/wind127/two-am 的 README.zh-CN.md「一键部署」在本机长期运行公寓，保留数据，交付访问、重启和备份方法。
```

1. [下载项目 ZIP](https://github.com/wind127/two-am/archive/refs/heads/main.zip)，将解压出的项目文件放到个人主目录的 `Apps/two-am/`，确保该目录下有 `server.js`。使用 Node.js 22.17 或更新的 22.x 版本，运行时无需安装 npm 依赖。已有实例请先按[升级说明](docs/DEPLOY.md)备份，保留原地址和数据目录。
2. Windows 可双击 `start-two-am.cmd`。也可在含 `server.js` 的目录运行下列命令，保留终端窗口。本机仅监听 `127.0.0.1`，只运行一个实例。

   ~~~sh
   node server.js
   ~~~

3. 打开 [本机公寓](http://127.0.0.1:3000/)，点「点亮房间」。按 Ctrl+C 停止，重启时从原目录执行同一命令。房间在 `data/two-am.sqlite`，钥匙在原浏览器的 Cookie 里。使用普通窗口，别清除站点数据。默认配置下，在项目目录运行 `node scripts/backup.js` 生成校验过的备份，另存一份到私有位置。
4. **验收与交付**　用临时数据目录和独立浏览器验证入住、留言与重启恢复，正式实例保留运行。交付实际访问地址、启动目录、启停命令和备份位置，勿向已有数据库写入测试资料。

**给朋友共用**　仅在获得对外部署授权、确定主机和域名后，按[多人部署指南](docs/DEPLOY.md)配置常驻单进程、私有持久卷、HTTPS 反代和 `PUBLIC_ORIGIN`。要部署只展示真实住户的版本，请在当前源码目录构建。GHCR 上较早发布的镜像仍可能包含示例房。

```sh
docker build -t two-am:local .
docker run -d --name two-am -p 3000:3000 -v two-am-data:/var/lib/two-am two-am:local
```

多人版依赖服务端，单独托管静态文件无法共享房间。

## 先住一晚

用两个浏览器窗口，自己扮演两位邻居。

1. 在普通窗口点「点亮房间」，选盏灯、养只宠物。入住后关掉房间面板，去屋顶点「留一盏灯」，写一句晚安，点「把灯留下」。
2. 在无痕窗口打开同一地址，入住另一间房，点「接一盏灯」，再点「说声谢谢」。两个普通标签页通常共用一个身份。
3. 回到第一个窗口，刷新后点「昨夜回音」。如果楼里已经有人在等，系统会先送出更早的灯。

试住也会在本机 `data/` 保存房间和互动，再次启动可继续。请用虚构资料。Node 22 可能打印 SQLite 实验性功能提示。

## 你走了，灯还亮着

在屋顶点「留一盏灯」。住户每晚可以留一句话，七天内只有一位邻居能接到。对方可以说声谢谢。点「午夜电台」看今晚的问题，随机读一段回答。每天北京时间早上六点换题。这里的电台是文字互动，右上角的夜间电台可以放音乐。

有未读消息时，屋顶入口显示「昨夜回音」。便签、漂流瓶、星星和感谢都会出现在里面。接到的灯和电台文字只在当晚展示，服务器仍保有明文。请不要填写个人信息。详见[留灯、投稿与回音](docs/PORCH.md)。

<p align="center">
  <img src="docs/moods.png" alt="公寓里的情绪地图" width="260">
  <img src="docs/radio.png" alt="午夜电台今夜话题" width="260">
  <img src="docs/observation.png" alt="带有模拟标记的两点观察海报" width="260">
</p>

**今夜同频**　公开心情后，地图告诉你此刻还有多少位住户和你一样。每晚北京时间 02:00，服务器保存[两点观察](docs/API.md#两点观察)汇总。公开心情的亮灯住户不足十人时，只数灯火。可在屋顶夜话、情绪地图或合影里打开，长按保存图片或复制当期链接。

## 今晚还醒着的理由

**情绪地图**　六栋楼分别代表想念、赶工、晚睡、放空、期待和休息。选一栋楼看看还有谁亮着灯，也能走进邻居的房间。预览不会公开自己的选择。主动公开后，关灯即隐藏，随时可以撤下。

**夜猫报告**　最近七天里，有几晚你回来过？这七天寄出的漂流瓶里，你回复了几封？保存一张 960 × 1280 的像素卡。卡片展示房间布置和五项计数，不写昵称、房号和正文。部分设备也能直接打开系统分享菜单。

**未来信**　给 7 天、30 天或 365 天后的自己写信。回到同一个浏览器，信到了，屋顶就会亮出提醒。请保留房间 Cookie，失去后无法补发钥匙。正式多人版的未来信加密存储，漂流瓶仍为明文。

<p align="center">
  <img src="docs/moods.png" alt="六栋情绪地图建筑与实时人数" width="245">
  <img src="docs/report.png" alt="星光收藏家夜猫报告" width="245">
  <img src="docs/future.png" alt="到期的七天信" width="245">
</p>

[夜记与隐私说明](docs/DIARY.md)

## 去邻居家坐坐

1. 在线时窗户亮起，离开前台或断线后约半分钟内熄灭，也可自己关灯。
2. 在「我的房间」复制链接，用另一个浏览器或无痕窗口打开。访客可以自由串门、看公开便签。敲窗或贴便签前先点亮自己的房间。入住后会回到刚才的房间，草稿只保留在当前页面，需要自己确认发送。作者和房主可以移除便签。
3. 新公寓从空楼开始。选择「随机串门」可以遇见亮灯的邻居。旧公寓保留原房号和历史记录，示例房不会出现在楼里或合影中。打开电台可选三首原创曲子，默认静音。
4. 选择「全楼合影」保存此刻的 PNG，或选择日期回看北京时间凌晨两点的楼。每 20 层分一张图。房间内还可以单独导出明信片。

<p align="center">
  <img src="docs/mobile.png" alt="手机上两列窗户的公寓" width="285">
  &nbsp;&nbsp;
  <img src="docs/bottle.png" alt="给还醒着的人写一封信" width="285">
</p>

## 第二晚再回来

**漂流瓶** · 入住后，给一位随机亮灯的邻居写信。没人在线时，信会留在海面，等下一位邻居捞起。一个瓶子只能被一人捞走。收信人可以回一封信、送一颗星。打开「寄出」就能读到回音。

**窗台收藏** · 进入自己的房间，在第 2、3、7 个到访日分别解锁月兔灯、樱花树和星轨仪。按北京时间计数，哪天没来，进度也保留。

**窗外天气** · 点右上角的云，切换晴夜、细雨、落雪、雷雨和流星雨。全楼天气每三小时变化一次，个人选择只影响自己的画面和即时照片。天气由公寓生成，无需定位。

<p align="center">
  <img src="docs/gifts.png" alt="第 3 个到访日的窗台收藏" width="285">
  &nbsp;&nbsp;
  <img src="docs/forecast.png" alt="在窗外看一场流星雨" width="285">
</p>

## 让朋友一起入住

复制出来的本机链接仅在同一台电脑上有效。多人访问需在同一个地址运行常驻服务，使用 HTTPS、单个 Node 进程和可写的持久卷。详见 [Docker Compose 和反向代理](docs/DEPLOY.md) 及 [接口与数据说明](docs/API.md)。GitHub 仓库保存代码，GitHub Pages 单独托管不能提供多人状态。

- **房门钥匙**保存在浏览器 Cookie 里。换设备、清除 Cookie 或身份过期后无法找回房间。昵称不唯一。
- **公开范围**包括昵称、心情、房间、便签和敲窗数。每天北京时间 02:00 服务自动存下公开房间场景，查看时再绘制高清图片。历史场景不含便签，后续编辑不会改写过去。该分钟服务离线会跳过当天。
- **漂流瓶**对收发双方匿名，在服务器与备份中明文保存。请勿写入敏感资料。住户可以举报和屏蔽，运营者通过[本地审核工具](docs/MODERATION.md)处理举报。
- **试运行**适合小圈子和小型社区。首次升级前运行 `node scripts/backup.js` 备份已有数据库。Compose 默认在持久卷内定时备份，仍需另存异机副本、指定审核人员并约定数据保留周期。详见[备份与恢复](docs/METRICS.md#在线备份与恢复演练)。

## 观察试住效果

[4.0 版本交接](docs/HANDOFF.md) · [值班室](docs/OPS.md) · [按夜统计样例](docs/night-metrics-demo.html) · [两点观察样图](docs/observation.png)

从[首批试住计划](docs/PILOT.md)开始。第一批可以先邀请 30 人，开启[小范围试住门禁](docs/TRIAL.md)。样本足够后再分批扩大。另备有[推广文案和短片](docs/LAUNCH.md)。

运行 `npm run ops` 打开[本机值班室](docs/OPS.md)，查看举报和两套真实统计。`npm run metrics:night` 按北京时间 06:00 换夜，统计入住速度、24 小时内互动与回应、次夜和第七夜回访、分享入口带来的入住。`npm run metrics:night-demo` 使用虚构住户验证[夜间口径](docs/NIGHT-METRICS.md)。

运行 `npm run metrics` 查看本地浏览器去重汇总。`node scripts/metrics.js --html data/pilot-01.html` 生成只保存在本机的新报告。运行 `npm run metrics:demo` 可用 420 位虚构访客检查计算方法。

[统计说明](docs/METRICS.md)列出七项指标和辅助转化率。回信率以寄出后满 168 小时的瓶子为分母，含未捞起的信。`npm run metrics:pilot` 可演练全部目标恰好达标的边界。`METRICS=0` 可关闭统计。统计表不保存 IP 和信件正文。

## 运行评测

~~~sh
npm ci
npx playwright install chromium firefox webkit
npm run evaluate
npm run pilot
npm run solo
~~~

`npm test` 覆盖服务端、负载、绘图、统计与恢复。`npm run test:e2e` 运行三种浏览器引擎。`npm run pilot` 用 OpenSSL 验证[隔离 HTTPS 环境](docs/PILOT-HTTPS.md)中的反代、重启和备份还原。`npm run solo` 构建并验证[单人试住版](docs/DIARY.md#单人试住)。浏览器测试不使用正式住户数据。

[4.0 计划与验收](docs/PLAN-v4.md) · [本次评测](docs/EVALUATION-v4.md) · [3.0 基线](docs/EVALUATION-v3.md) · [2.0 基线](docs/EVALUATION-v2.md) · [初版基线](docs/EVALUATION.md)

## 制作素材

`node scripts/lights-video.js` 可复现[灯火短片](docs/lights.mp4)和[模拟海报](docs/observation.png)。只生成海报可加 `--poster`。短片是创作的接灯故事，不取用任何真实住户的房间或消息。

`node scripts/preview.js` 使用独立演示楼与可调时钟重绘预览图、明信片和夜猫卡。随后运行 `node scripts/teaser.js --diary` 可生成 3.0 夜记短片。`--bottle` 生成[漂流瓶短片](docs/bottle.mp4)，去掉参数可生成[初版敲窗短片](docs/night.mp4)。三支竖屏短片各 16 秒，配乐为原创曲目《末班电车》，需要支持 libx264 与 AAC 的 FFmpeg，可通过 FFMPEG 环境变量指定路径。素材均使用虚构住户。

房间、住户和天际线使用 Canvas 逐像素绘制。随附字体为 [Fusion Pixel 12px Proportional SC](https://github.com/TakWolf/fusion-pixel-font)，取自 @fontsource/fusion-pixel-12px-proportional-sc 5.3.1。首屏使用重新命名的 Night Tenants 字体子集，两者均按 [SIL Open Font License 1.1](docs/OFL.txt) 分发。更新固定界面文字后，可用配有 fontTools 的 Python 执行 `python -B -X utf8 scripts/type.py` 重建子集，访客输入中缺少的字形由系统字体补齐。
