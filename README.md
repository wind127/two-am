# 凌晨两点，还有谁没睡？

**夜猫公寓**是一栋可以住进去的像素小楼。点亮一扇窗，写下今晚还醒着的理由。也可以敲敲邻居的窗，留一张明天醒来才会看见的便签。

[16 秒竖屏短片](docs/night.mp4) · [示例明信片](docs/postcard.png) · [部署说明](docs/DEPLOY.md) · [评测报告](docs/EVALUATION.md)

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
  <img src="docs/decorate.png" alt="布置房间的实时预览" width="285">
</p>

## 让朋友一起入住

复制出来的本机链接仅在同一台电脑上有效。多人访问需在同一个地址运行常驻服务，使用 HTTPS、单个 Node 进程和可写的持久卷。详见 [Docker Compose 和反向代理](docs/DEPLOY.md) 及 [接口与数据说明](docs/API.md)。GitHub 仓库保存代码，GitHub Pages 单独托管不能提供多人状态。

- **房门钥匙**保存在浏览器 Cookie 里。换设备、清除 Cookie 或身份过期后无法找回房间。昵称不唯一。
- **公开范围**包括昵称、心情、房间、便签和敲窗数。每天北京时间 02:00 服务自动存下公开房间场景，查看时再绘制高清图片。历史场景不含便签，后续编辑不会改写过去。该分钟服务离线会跳过当天。
- **适用边界**为朋友小圈子与小型社区。服务提供基础限流和便签移除。面向陌生人开放前，应准备举报审核、数据清理和备份。服务用短轮询同步，人数按活跃房间去重。

## 运行评测

~~~sh
npm ci
npx playwright install chromium firefox webkit
npm run evaluate
~~~

`npm test` 覆盖服务端、压测和像素绘制。`npm run test:e2e` 运行浏览器交互。浏览器测试使用独立的内存数据库。[计划与验收标准](docs/PLAN.md) 和 [实测结果](docs/EVALUATION.md) 记录了修复过程与验证边界。仓库也保留了手动触发的 Evaluate 工作流。

## 制作素材

`node scripts/preview.js` 在独立示例楼里将时间固定至两点，重绘 README 的预览图和明信片。`node scripts/teaser.js` 用同一套房间、夜景和原创曲目《末班电车》生成短片，需要支持 libx264 与 AAC 的 FFmpeg，可通过 FFMPEG 环境变量指定路径。素材均使用虚构住户。

房间、住户和天际线使用 Canvas 逐像素绘制。随附字体为 [Fusion Pixel 12px Proportional SC](https://github.com/TakWolf/fusion-pixel-font)，取自 @fontsource/fusion-pixel-12px-proportional-sc 5.3.1，按 [SIL Open Font License 1.1](docs/OFL.txt) 分发。
