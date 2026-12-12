# 凌晨两点，还有谁没睡？

**夜猫公寓 2.0** 是一栋可以住进去的像素小楼。点亮一扇窗，写下今晚还醒着的理由。把一封匿名短笺放进海里，明天回来看看，有没有人给你送了一颗星。

[漂流瓶短片](docs/bottle.mp4) · [敲窗短片](docs/night.mp4) · [房间明信片](docs/postcard.png) · [部署说明](docs/DEPLOY.md) · [评测结果](docs/EVALUATION-v2.md) · [合成数据看板](docs/metrics-demo.html)

![夜猫公寓的星空、屋顶和房间](docs/apartment.png)

## 先住一晚

安装 Node.js 22.17 或更新的 22.x 版本。在项目目录运行下面一行，无需安装运行依赖、申请 API Key 或联网加载素材。

~~~sh
node server.js
~~~

打开 [本机公寓](http://127.0.0.1:3000/)。Windows 也可以双击 `start-two-am.cmd`。Node 22 可能打印 SQLite 实验性功能提示。默认只在本机监听，按 Ctrl+C 停止。再次启动会读取 `data/` 里的房间。

1. 选择「点亮房间」，换一盏灯、选只宠物，写下心情。在线时窗户亮起，离开前台或断线后约半分钟内熄灭，也可自己关灯。
2. 在「我的房间」复制链接，用另一个浏览器或无痕窗口打开，就能以邻居身份敲窗和贴便签。访客无须入住。作者和房主可以移除便签。
3. 选择「随机串门」优先遇见亮灯的真实邻居。楼下六层是虚构的 18 间示例房，不计入在线人数。打开电台可选三首原创曲子，默认静音。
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

从[第一批夜猫试住计划](docs/PILOT.md)开始。先请一小组人走一遍投信和回访，再分批观察 100 位新住户。文档附有可配短片使用的邀请草稿。

运行 `npm run metrics` 查看本地浏览器去重汇总。`node scripts/metrics.js --html data/pilot-01.html` 生成只保存在本机的新报告。运行 `npm run metrics:demo` 可用 420 位虚构访客检查计算方法。

[统计说明](docs/METRICS.md)列出访问转入住、次日和第七日留存、主动互动及分享意向的计算口径。完整观察日结束前会显示等待人数，样本不足时不标达标。`METRICS=0` 可关闭统计。统计表不保存 IP 和信件正文。

## 运行评测

~~~sh
npm ci
npx playwright install chromium firefox webkit
npm run evaluate
~~~

`npm test` 覆盖服务端、负载、像素绘制、统计与恢复。`npm run test:e2e` 运行浏览器交互。浏览器测试使用独立的内存数据库。[2.0 计划与验收](docs/PLAN-v2.md)和[实测结果](docs/EVALUATION-v2.md)记录了修复过程与验证边界。另有手动触发的 Evaluate 工作流和[初版基线](docs/EVALUATION.md)。

## 制作素材

`node scripts/preview.js` 在独立示例楼里将时间固定至两点，重绘 README 的预览图和明信片。`node scripts/teaser.js --bottle` 生成漂流瓶短片，去掉参数可生成初版敲窗短片。两支竖屏短片各 16 秒，配乐为原创曲目《末班电车》，需要支持 libx264 与 AAC 的 FFmpeg，可通过 FFMPEG 环境变量指定路径。素材均使用虚构住户。

房间、住户和天际线使用 Canvas 逐像素绘制。随附字体为 [Fusion Pixel 12px Proportional SC](https://github.com/TakWolf/fusion-pixel-font)，取自 @fontsource/fusion-pixel-12px-proportional-sc 5.3.1，按 [SIL Open Font License 1.1](docs/OFL.txt) 分发。
