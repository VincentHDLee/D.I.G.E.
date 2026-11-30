# 纯 Web 交付：移除 Android 构建并明确 Docker 分支边界

> 日期：2026-11-30｜状态：用户在了解实际文件与分支状况后确认，按本文件实施；不推送、不向原上游仓库提交。
> 应用保持当前功能版本，不因清理自动递增，不生成 APK、不开 Android SDK 或模拟器。

## 一、实际核查结果

- 当前仓库 **没有** `android/app/src/main/AndroidManifest.xml`、完整 Android 工程或 APK 文件。
- 仍存在 `capacitor.config.ts`、`scripts/ci/build-apk.yml`、`@capacitor/android`、`@capacitor/core`、`@capacitor/cli`，以及 `cap:sync`、`cap:android`、`cap:open:android` 三个入口和对应 lockfile 内容。
- `scripts/ci/build-apk.yml` 只有复制进 `.github/workflows` 后才启用，当前生产 CI 并没有 Android 构建步骤。
- 当前 Docker 文件有两部分：生产 Web 构建 + Nginx，和本地源码挂载开发容器；开发容器映射宿主 `3001` 与容器 `5173`。
- 用户要求当前 fork 的开发与 Linux Web 部署继续使用 Docker；本地 `upstream-pr` 及其 fork 追踪分支目前版本相同，也确实包含 Docker 和 Capacitor 文件。
- 已核对的上游基线 `21c2a0a` 中，没有这四个 Docker 文件。因此 `upstream-pr` 不添加这些文件即可保持其面向上游的纯 Web 增量，**不需要也不应改写上游已有历史**。

## 二、当前 fork 分支的改动

1. 删除 Capacitor 配置及未激活的 APK 构建模板，不删除未跟踪的 `.snow/`，不手工批量删第三方缓存。
2. 从声明与 lockfile 中移除 Capacitor 三项专用依赖，清除专用命令。
3. 当前 Web 部署说明改为 Linux/Nginx + Docker 开发与生产，删除实际 APK/SDK/Capacitor 指导，不再暗示本项目发布安卓包。
4. 保留 `Dockerfile`、`Dockerfile.dev`、`docker-compose.yml`、`docker-compose.dev.yml`、Nginx 配置及开发容器引用，不改变容器/Browser 的现有地址或端口。
5. PWA、Web Share、浏览器存储和分享域名的网页行为保持，不因移除 Capacitor 删除 PWA 资源。

## 三、upstream-pr 分支的改动

只处理**本地** `upstream-pr`，不修改现有 fork 分支之外的原上游内容，不推送到远程。

在独立工作树 `D:\SoftwareDevelopCase\.tmp-recovery\upstream-pr-web-only` 操作，避免切换主分支让正在运行的前端 HMR 变更源码：

- 去除本分支新增的 Docker 构建、开发配置及容器 IDE 入口，避免保留一个指向已移除 compose 文件的配置。
- 同时去除 Android/Capacitor 配置、依赖和打包模板。
- 保留 Web 应用本身与真实已有功能，不把后期当前 fork 的新功能或本 fork 文档塞进 PR 分支。
- 对照上游基线验证最终不以本 PR 引入 Docker/Android；任何本地新提交仍然先留给用户检查，等明确指定远程目标后才可能另外授权推送。

## 四、验证与回滚

- 依赖与 lockfile 必须使用项目包管理器更新，禁止简单删 JSON 段落造成不一致。
- 当前分支重新进行类型、lint、生产构建及锁文件一致性检查；必须仍生成普通 Web/PWA 产物。
- PR 分支在独立工作树使用自己的声明安装/验证。若本机离线缓存不足以安装固定版本，明确报告缺少的环境步骤，不伪装已验证，也不绕过锁文件。
- 不启动 Android 构建、不找新 SDK、不增加另一个前端服务、不强制抓一副模拟器截图代替验收。
- 两边都保持独立、可审查的本地提交。功能修改始终可依据各自提交之前的 Git 树恢复。当前 Vite/Docker 开发配置不能因这一清理受损。

## 五、明确不做

不删除 Docker，不把 Docker 发送到上游；不改远程分支；不改原上游历史；不移除 PWA；不把网页 share/offline 逻辑误认成 Android Runtime；不自动转换到 Electron 或另一个原生框架。

## 六、核查、实施与验证结果

- 当前 fork 已删除 `capacitor.config.ts` 与 `scripts/ci/build-apk.yml`，移除三项 Capacitor 依赖及三个命令；对应 lockfile 依赖由包管理器更新。`Dockerfile*`、两个 compose、`.devcontainer` 与 `.dockerignore` 在 fork 中保持不变。
- `docs/docker-apk.md` 更名为 `docs/docker.md`，正文只保留 Docker 开发与 Linux Web 部署边界。原 APK 指导不再作为本仓库的构建入口。
- 本地 `upstream-pr` 工作树去除本分支原有的 Docker/容器 IDE 配置和 Capacitor APK 入口，未将 fork 文档或后期功能带入此分支。相对已核对上游 `21c2a0a` 的构建相关文件差异为空，意味着该 PR 不再引入 Docker 或 Android 构建配置。
- **通用 Web/Nginx 配置与旧分享链接 URL 回退保留**；旧协议的 URL 处理不是安卓工程、SDK、Capacitor 依赖或构建模板。`@capacitor/*`、`cap:*` 和 APK 模板在两工作树均已核查不存在。
- 依赖在锁定版本的范围内同步；本机离线缓存缺元数据时，使用官方 npm registry 补齐，再通过主工作树离线 frozen-lockfile 安装一致检查。没有擅自升级 PNPM/package.json 中的其它工具声明。
- fork 与上游 PR 的 TypeScript、完整 lint 与 `pnpm build` 全部通过；真实现代 Web/PWA 构建仍有效，没有执行 Capacitor、Gradle、SDK 或 APK 步骤。
- 本次未重新构建或启停容器，Docker 文件按原样保留，所以不把 Web 构建通过夸大为重新验证了容器部署。原先的前端开发源码主工作树未因整理 PR 切换分支。
- 两边已分别本地提交：fork 的 `5c4d6af chore(web): remove Android packaging`，以及本地 `upstream-pr` 的 `7742382 chore: scope upstream PR to web delivery`。均未 push、未请求原上游合并、未变更原上游历史。`fork/upstream-pr` 远程跟踪引用仍保持 `7fcfffc`。独立工作树保留供审查，不影响 fork 当前前端开发和 Docker 使用。

原始检查日志：`D:\SoftwareDevelopCase\.tmp-recovery\upstream-review\docker-android-cleanup-validation.log`。
