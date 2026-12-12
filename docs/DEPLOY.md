# 部署夜猫公寓

这是一台常驻的 Node 服务，页面和 API 共用一个站点。SQLite 保存房间、便签、敲窗次数和每天的两点留影。在线心跳、房间视图缓存和限流由单进程管理，请只运行一个实例。服务不能仅靠 GitHub Pages 运行。

## 直接启动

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

看到 night 为 healthy 后访问 http://127.0.0.1:3000/ 。健康检查每 30 秒读取一次 /api/state，验证响应中存在房间列表。排查启动失败时可查看以下日志。

~~~sh
docker compose logs --tail=80 night
~~~

- 容器在内部监听 3000，宿主机默认仅绑定 127.0.0.1。若端口已被占用，在项目根目录的本地 .env 中写入 TWO_AM_PORT=3100 后重新执行启动命令。
- 基于[官方 Node 22 精简镜像](https://github.com/nodejs/docker-node/blob/main/22/bookworm-slim/Dockerfile)，用 node 用户启动。容器根文件系统只读，数据库写入命名卷 night-data 内的 db 目录。构建时只复制运行必需的源码、公开资源、包信息和字体许可。
- 首次挂载时，[Docker 会把镜像里的初始目录复制到空卷](https://docs.docker.com/engine/storage/volumes/#mounting-a-volume-over-existing-data)。其中 db 目录归 node 所有，权限为 0700。保留默认复制行为。替换为已有卷或宿主目录时，先核对数据库及其父目录属主和权限，确保容器用户可以创建 SQLite 日志和共享内存文件。

### 本机验收与备份

1. 在浏览器中入住并修改心情，在另一浏览器中查看房间和发送便签。
2. 执行 docker compose restart night。恢复健康后，用原浏览器重新打开页面，核对房间和便签。第一次心跳会重新点灯。
3. 备份时先暂停写入。下例将完整数据目录复制到项目外一个新的私有路径，请为每份备份选用不同目录。

~~~sh
docker compose stop night
docker compose cp night:/var/lib/two-am/db ../two-am-backup-01
docker compose start night
~~~

备份包含公开信息与身份摘要，请限制访问。更新前备份，保留 Compose 项目名和命名卷。重建镜像时使用 docker compose up -d --build。更换项目名会切换到另一组卷。恢复时先用隔离的新卷进行验证，保留原卷直到验收完成。不要移除数据卷。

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

在项目根目录的本地 .env 中指定对外源，包含协议和域名。如使用非标准端口，也要写入端口。替换示例域名后再执行 docker compose up -d。

~~~dotenv
PUBLIC_ORIGIN=https://night.example.org
TRUST_PROXY=1
~~~

仅在服务端口受控、只能由可信代理访问且代理覆盖 X-Real-IP 时启用 TRUST_PROXY。多层代理需先核对访客地址的可信来源。启用 PUBLIC_ORIGIN 后请在该 HTTPS 域名完成写入验收，本地回环地址与站点域名不再同源。Cookie 是找回个人房间的唯一凭据，换域名不会自动迁移浏览器身份。

公开运营前需要明确内容审核、举报处理、数据保留与备份策略。房间心情可能进入每日公开留影，别把敏感信息写进心情。具体限额、身份规则和存档说明见 [API 文档](API.md)。

## 手动运行评测

在 GitHub 仓库的 Actions 页面选择 Evaluate，再选择 Run workflow。工作流只接受手动触发，使用 Ubuntu 24.04、Node 22.x 和只读仓库内容权限。两项 GitHub 官方操作已固定到 [checkout v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1) 和 [setup-node v7.2.0](https://github.com/actions/setup-node/releases/tag/v7.2.0) 对应的提交。工作流只做评测，不发布镜像、不部署站点。

要在 Ubuntu 本地复现评测，请运行以下命令。浏览器系统依赖安装可能需要管理员权限。

~~~sh
npm ci
npx playwright install --with-deps chromium firefox webkit
npm run evaluate
~~~
