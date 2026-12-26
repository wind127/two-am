# 部署夜猫公寓

**4.0 试住**　先确认备份、举报值班安排和数据保留期限。小范围体验可开启[口令门禁](TRIAL.md)，不会在默认启动时自动开启。请不要在生产入口公开[本机后台](OPS.md)。单人演示与正式站点相互独立。

**从 3.0 升级**　先用 3.0 的 `node scripts/backup.js` 创建并验证副本，停止旧实例，再将 4.0 指向同一个 DATA_DIR。首次启动在事务内放宽举报类型约束，逐行核对原记录并保留编号。历史身份与自然日统计继续工作。新回音、按夜计数和两点观察只从升级后开始。回退时保留新库，单独从升级前备份恢复，核对切换期间写入的差异后再决定是否回退。

这是一台常驻的 Node 服务，页面和 API 共用一个站点。SQLite 保存房间、便签、漂流瓶、成长记录、审核记录、统计事件和每天的两点留影。在线心跳、房间视图缓存和限流由单进程管理，请只运行一个实例。服务不能仅靠 GitHub Pages 运行。

**从 1.0 升级**时先用 2.0 中的 `node scripts/backup.js` 指向旧 DATA_DIR，保留并校验副本，再启动新服务。1.0 容器内没有该脚本，可停服后复制完整 db 目录到新位置并留存。新版本启动会自动建表。保留原域名、端口、卷和浏览器 Cookie，旧房号和历史合影继续可用。需要回退时，停写后使用旧版程序和升级前的独立副本。提前确认能够接受恢复点之后的写入损失。

## 直接启动

**Railway 从 GitHub 构建**　将 Dockerfile 路径设为 `Dockerfile.railway`。Railway 会拒绝带有 `VOLUME` 指令的构建文件。由服务挂载原持久卷到 `/var/lib/two-am`，保持 `DATA_DIR=/var/lib/two-am/db`，只运行一个实例。

**从带示例房的版本升级**　先创建并校验数据库备份，保留原域名、持久卷、`DATA_DIR` 和单实例设置。用本提交构建的镜像默认运行 `node server.js`，新库从空楼开始。旧版镜像本身不包含这次修改。若之前用自定义启动脚本给旧镜像打补丁，请在切换时保留必要的卷权限设置，去掉旧补丁步骤，以免源码校验失败。

升级无需清表或调整房号。旧版无主示例房及关联记录保留在库内，公寓、随机串门和新旧合影只展示可见的真实住户。上线后用原浏览器核对房号与便签，并确认 `GET /api/state` 中所有房间的 `demo` 均为 `false`，`GET /seeds.js` 返回 404。测试和单人预览使用的虚构住户不随默认服务发布。

从 2.0 升到 3.0 前用 `node scripts/backup.js` 创建并校验旧库快照，停掉旧实例后在原 DATA_DIR 启动。新表自动创建。不要让两个进程共用一个公寓。情绪地图只存在当前进程中，重启后需重新选择。升级演练可先使用 `npm run pilot`，见[本机 HTTPS 流程](PILOT-HTTPS.md)。

手机单人试住版通过静态站点独立运行，邻居和时间由浏览器模拟。真实试住需要下述常驻进程、域名、受控的 HTTPS 反代和持久卷。不能把单人站的统计当作运营数据。

使用 Node 22.17 或更新的 22.x 版本。在项目根目录执行以下命令，运行时无需安装 npm 包。

~~~sh
node server.js
~~~

访问 http://127.0.0.1:3000/ 。默认数据库为当前目录的 data/two-am.sqlite。部署到主机时，为服务配置独立的非特权系统用户和持久目录，用 DATA_DIR 指向该用户可读写的私有位置。将数据库放在静态资源目录以外。服务要在北京时间 02:00 至 02:01 之间运行，才能记录当天全景。

## Docker Compose

需要支持 Linux 容器的 Docker Engine 和 Compose v2。在项目根目录执行以下命令。

~~~sh
docker compose config
docker compose up -d --build
docker compose ps
~~~

看到 night 为 healthy 后访问 http://127.0.0.1:3000/ 。健康检查每 30 秒读取一次 /healthz，确认进程能响应，不发放身份或累计访问。需另测入住和写入。排查启动失败时可查看以下日志。

~~~sh
docker compose logs --tail=80 night
~~~

- 容器在内部监听 3000，宿主机默认仅绑定 127.0.0.1。若端口已被占用，在项目根目录的本地 .env 中写入 TWO_AM_PORT=3100 后重新执行启动命令。
- 基于[官方 Node 22 精简镜像](https://github.com/nodejs/docker-node/blob/main/22/bookworm-slim/Dockerfile)，用 node 用户启动。容器根文件系统只读，数据库写入命名卷 night-data 内的 db 目录。构建时只复制运行必需的源码、公开资源、包信息和字体许可。
- 首次挂载时，[Docker 会把镜像里的初始目录复制到空卷](https://docs.docker.com/engine/storage/volumes/#mounting-a-volume-over-existing-data)。其中 db 目录归 node 所有，权限为 0700。保留默认复制行为。替换为已有卷或宿主目录时，先核对数据库及其父目录属主和权限，确保容器用户可以创建 SQLite 日志和共享内存文件。

### 本机验收与备份

1. 在浏览器中入住并修改心情，在另一浏览器中查看房间和发送便签。
2. 执行 docker compose restart night。恢复健康后，用原浏览器重新打开页面，核对房间和便签。第一次心跳会重新点灯。
3. Compose 启动时及之后每 24 小时在卷内自动备份。手动生成、验证和导出时，将下例中的 NAME.sqlite 换成命令输出的文件名，选择全新的私有目标路径。

~~~sh
docker compose exec night node scripts/backup.js
docker compose exec night node scripts/backup.js --verify /var/lib/two-am/db/backups/NAME.sqlite
docker compose cp night:/var/lib/two-am/db/backups/NAME.sqlite ../NAME.sqlite
docker compose exec night node scripts/metrics.js
docker compose exec night node scripts/moderate.js list
~~~

备份含私信与身份摘要，请限制访问。卷内副本会与原库一起受到磁盘故障影响，需另存异机加密副本。脚本保留所有备份，须监控空间。按[恢复演练](METRICS.md#在线备份与恢复演练)在独立路径还原并核对。更新时保留 Compose 项目名和命名卷。重建镜像时使用 docker compose up -d --build。更换项目名会切换到另一组卷。保留原卷直到验收完成。

## 使用 HTTPS 对外访问

在同一宿主机上准备好域名和 TLS 证书。将下面的片段放入已配置好 HTTPS 的 Nginx 站点内。端口应与 TWO_AM_PORT 一致。

~~~nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $http_host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_cache off;
}
~~~

在项目根目录的本地 `.env` 中指定对外源，包含协议和域名。如使用非标准端口，也要写入端口。部署前替换示例域名。

~~~dotenv
PUBLIC_ORIGIN=https://night.example.org
TRUST_PROXY=1
~~~

- **Docker Compose**　在项目目录运行 `docker compose up -d --build`，由 compose.yaml 把列出的配置传给服务进程。`TWO_AM_PORT` 控制宿主机映射端口。
- **直接运行 Node**　可由进程管理器注入环境变量，或在项目目录运行 `node --env-file=.env server.js`。单独运行 `node server.js` 不会读取配置文件。直接部署用 `PORT` 配置监听端口，默认 3000。使用自定义 `DATA_DIR` 时，备份、统计和值班室也要指向同一目录，例如 `node --env-file=.env scripts/ops.js`。
- **Windows 双击启动**　两个启动脚本只用于默认本机体验，均指向项目下的 `data`。`start-two-am.cmd` 固定监听 127.0.0.1:3000，清空对外源和试住口令配置。需要启用门禁时请选择上面两种部署方式之一。

仅在服务端口受控、只能由可信代理访问且代理覆盖 X-Real-IP 时启用 TRUST_PROXY。多层代理需先核对访客地址的可信来源。启用 PUBLIC_ORIGIN 后请在该 HTTPS 域名完成写入验收，本地回环地址与站点域名不再同源。Cookie 是找回个人房间的唯一凭据，换域名不会自动迁移浏览器身份。

## 开放试住前的验收

- 检查 HTTPS 域名下的首页和 `/healthz`，确认直连端口未向外开放，Cookie 含 Secure。使用两个独立浏览器验收入住、投信、回复与屏蔽，确认反代未缓存各自的信箱。
- 在演练环境提交一次举报，按[审核流程](MODERATION.md)检查隐藏和恢复。确定值班、申诉渠道、隐私说明、留存周期和备份责任人。漂流瓶、留灯和电台文字以明文保存。未来信正文由服务端加密存储，丢失原浏览器 Cookie 后无法靠数据库备份找回正文。房间资料里的心情会进入每日公开留影。
- 核对在线备份日志并恢复异机副本。检查存储空间、反代限流和服务重启后的房间状态。首批试用和演练使用独立数据目录，避免污染产品指标。
- `METRICS=0` 可关闭新统计。公开试用前确认统计告知与[计算口径](METRICS.md)，运行 `node scripts/metrics.js` 读取试住结果。请求限额与数据接口见 [API 文档](API.md)。

## 手动运行评测

在 GitHub 仓库的 Actions 页面选择 Evaluate，再选择 Run workflow。工作流只接受手动触发，使用 Ubuntu 24.04、Node 22.x 和只读仓库内容权限。两项 GitHub 官方操作已固定到 [checkout v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1) 和 [setup-node v7.2.0](https://github.com/actions/setup-node/releases/tag/v7.2.0) 对应的提交。工作流只做评测，不发布镜像、不部署站点。

工作流还会进行 HTTPS 演练、单人试住验证，并在运行器本机启动容器，验证健康端点、备份、审核与统计命令。要在 Ubuntu 本地复现应用评测，请运行以下命令。浏览器系统依赖安装可能需要管理员权限。

~~~sh
npm ci
npx playwright install --with-deps chromium firefox webkit
npm run evaluate
~~~
