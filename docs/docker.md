# Linux Web 部署与 Docker 开发

适用范围：fork 的 Linux Web 部署与 Docker 开发；不提供 Android 原生打包链路。

## 生产镜像

```bash
docker compose build
docker compose up -d
# http://localhost:8080
```

或：

```bash
docker build -t dige:local .
docker run --rm -p 8080:80 dige:local
```

- 多阶段：`node:22-alpine` + `pnpm@9.13.0` → `nginx:alpine`
- SPA：`try_files`；SW/manifest：不缓存；哈希静态资源：长缓存

## 开发容器

```bash
docker compose -f docker-compose.dev.yml up --build
# http://localhost:3001  （宿主机 3001 → 容器 5173）
# 本开发机局域网真机测试：http://192.168.1.100:3001
```

本机直接运行 `pnpm dev` 仍走 `http://localhost:3000`，与 Docker 端口是两个独立入口。Docker HMR 固定客户端端口 3001，主机名跟随当前页面，因此电脑用 `localhost`、手机用局域网 IP 都能连接到正确地址；无需额外调整 `server.hmr.host`。

VS Code / Cursor：Reopen in Container（`.devcontainer/devcontainer.json`）。
源码挂载 + 匿名卷 `/app/node_modules`，避免 Windows 与 Linux 依赖冲突。

## 分支边界与分享链接

- 当前 fork 保留这些 Docker 配置，用于本地开发与 Linux Web 部署。
- Docker 配置不作为面向上游的构建交付内容；`upstream-pr` 单独整理，不包含这类文件。
- 本地页面或自定义部署打开的分享链接仍可回落到配置的站点域名，网页分享和 PWA 行为不依赖原生应用。
