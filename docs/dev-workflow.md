# D.I.G.E. 开发、验收与交付指南

> 记录日期：2026-11-27｜2026-11-30 补充上游纯 Web 和 Docker 边界｜适用：本 fork 后续开发轮次｜状态：**现行有效**
> 依据：2026-11-27 本地演练——从 `main`（`eb0fad0`）重新过滤 `docs/`，得到的提交与 `fork/upstream-pr` 完全相同（`7983227`），证明过滤结果可复现。
> 纯流程文档，不单独递增四位版本（见 [VERSIONING.md](dev-history/VERSIONING.md) 第二节第 5 条）。

> [接手指南](README.md) · [产品验证基线](CURRENT_STATE.md) · [架构](architecture.md)
> 本文件是远程交付阶段的流程约束，不是每次本地完成实现后的自动推送清单。普通本地 commit 不自动授权任何远程操作。选择具体发布、贡献和最小文件范围后，才按各自的明确授权推进。
> 历史分支过滤、带租约强推等例子仅服务于当时批准的旧分支维护，不能当作重写公开历史的普遍许可，也不能替代 `fork/main` 的正常普通推送验证。

## 本地运行与部署

本机使用 Node.js 22 或更高版本和 pnpm 9.13.0。首次运行执行 `pnpm install --frozen-lockfile`。开发页选本机或 Docker 其中一个入口，已有开发容器可直接复用。

### 开发容器

```bash
docker compose -f docker-compose.dev.yml up --build
# http://localhost:3001  （宿主机 3001 → 容器 5173）
# 局域网示例，替换为宿主机实际地址：http://192.168.1.100:3001
```

本机直接运行 `pnpm dev` 仍走 `http://localhost:3000`，与 Docker 端口是两个独立入口。Docker HMR 固定客户端端口 3001，主机名跟随当前页面，因此电脑用 `localhost`、手机用局域网 IP 都能连接到正确地址；无需额外调整 `server.hmr.host`。

VS Code / Cursor：Reopen in Container（`.devcontainer/devcontainer.json`）。
源码挂载 + 匿名卷 `/app/node_modules`，避免 Windows 与 Linux 依赖冲突。

### Linux Web 生产镜像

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

### 分支边界与分享链接

- 当前 fork 保留这些 Docker 配置，用于本地开发与 Linux Web 部署。
- Docker 配置不作为面向上游的构建交付内容；`upstream-pr` 单独整理，不包含这类文件。
- 本地页面或自定义部署打开的分享链接仍可回落到配置的站点域名，网页分享和 PWA 行为不依赖原生应用。

### Cloudflare Pages

| 项 | 值 |
| --- | --- |
| Framework preset | Vite |
| Build command | `pnpm build` |
| Output directory | `dist` |
| Node / pnpm | `NODE_VERSION=22`、`PNPM_VERSION=9.13.0` |

`public/_redirects`（SPA 回退）与 `public/_headers`（缓存策略）随构建进 `dist/`。

## 本地验收

从项目根目录执行。以 [CI 清单](../.github/workflows/ci.yml)为完整命令来源，测试数量和指纹见[产品验证基线](CURRENT_STATE.md)。

1. 依次运行 `pnpm run i18n translate`、`pnpm run typecheck`、`pnpm run lint`。八语言翻译及公告操作见[项目约定](../CLAUDE.md)。
2. 执行 CI 的 Self tests 和 TypeScript regression tests 两组命令。新增测试同步注册。求解快照异常先比较候选差异，燃料编码下标保持稳定，新燃料只追加到 FUELS 末尾。
3. 运行 `pnpm build` 和 `pnpm exec tsx scripts/selftest-pwa-cache.mjs`。预缓存检查只覆盖构建资源，离线与升级另行验收。
4. 移动或删除被导入的模块后实开开发页，排查旧路径造成的白屏，见[交接文档](handover.md)已知坑 11。用 `pnpm preview` 可预览构建产物。

## 一、远端与分支

| 名称 | 指向 | 用途 |
| --- | --- | --- |
| `origin` | `https://github.com/djkcyl/D.I.G.E.` | 上游，只读；基线 `origin/main` |
| `fork` | `https://github.com/VincentHDLee/D.I.G.E.` | 本项目，开发与部署 |
| `main`（本地 / `fork/main`） | 开发主干 + Cloudflare Pages 部署源 | **含 `docs/`**；所有开发都先落在这里 |
| `upstream-pr`（本地 / `fork/upstream-pr`） | 上游 PR 的源分支 | 由批准的 `main` 代码机械过滤私有文档、Docker 和 Android 构建附加生成，**不在其上堆叠手工功能提交** |
| `archive/*` tag | 历史分支归档 | `feature-input-rate-limiter`（原 PR #17）、`chore-dev-selftests-2026-08-17` 等，只读 |

历史上游 PR：[#18](https://github.com/djkcyl/D.I.G.E./pull/18)，现知为 **CLOSED**（原 `VincentHDLee:upstream-pr` → `djkcyl:main`），不是持续打开或默认续接的候选。#17 已关闭并归档为 tag。重开旧 PR 或从当前基线新提 PR，均需用户明确选择目标与范围。

`docs/`（含 `dev-history/`）**只在 fork `main` 维护，不发给上游**；README、代码、`scripts/`、CI 随 PR 走时仍需满足下游交付范围。README 等随 PR 的文件不得链接到 `docs/` 内文件（上游没有这些路径）。

**用户已确认的上游偏好**：不引入 Android / Capacitor / SDK / APK 构建；不把 fork 的 Docker 开发部署配置强加给上游；不要夹带整体重构、无关依赖升级或额外性能改造。优先保留已有 Web 行为，把变更控制在用户原来问题和最小可审查文件集合内。本文的过滤与复核按此执行，而不是默认“删掉 `docs/` 就等于符合上游偏好”。

上游此前关于工具链的意见没有逐项书面细化，不应扩写成“不得提供任何新功能”。仍有不确定需求先与用户对齐。分享 URL 的旧协议回退属于网页兼容，不等于原生构建能力；不能仅凭几个字样删坏分享或 PWA 行为。

## 二、一轮开发的完整步骤

### 1. 方案与批准（在 `main`）

1. 在 `docs/dev-history/` 新建 `YYYY-MM-DD_主题.md`，头部写记录日期、四位版本、状态 `待审批`、代码基线；在 [索引](dev-history/README.md) 登记。
2. 用户批准后状态改为 `已批准·执行中`，再动代码。待议文档不是开工授权。

### 2. 编码与本地验收（在 `main`）

1. 按本文「本地验收」完成检查。
2. 提交用 Conventional Commits（英文小写）。**代码改动和 `docs/` 改动尽量分开提交**：纯 docs 的提交会在过滤时被整条剔除，混合提交则只保留代码部分，但提交说明原样带到上游。
3. **每完成一个功能 / 修复模块并通过对应检查，就立即同步现行开发文档，不等整轮结束。** 至少回写 [`handover.md`](handover.md) 的现行行为、待办和已知坑；行为或接口变化还要同步 [`architecture.md`](architecture.md)、[`pool-adjust-chain.md`](pool-adjust-chain.md) 等相关专章。任务书保存方案与验收证据，不能替代现行说明。这样后续模型或新话题可以直接从文档接手，不依赖当前会话上下文。

### 3. 收口并推 fork `main`

1. 把结果摘要、验收命令、交付 commit、`已验收` 状态写回任务文档并更新索引（单独一个 `docs:` 提交）。
2. `git push fork main`，确认 fork 上 CI（`push: main` 触发）通过、Pages 部署正常。
3. **已推送的 `main` 历史不再 rebase / amend / squash。** 否则重新过滤出来的提交 SHA 会变，`upstream-pr` 只能强推，PR 里的评审上下文也会断。

### 4. 生成纯 Web `upstream-pr`（过滤 fork 私有内容与构建附加）

在仓库根目录（PowerShell）执行。Windows 上过滤 40 个提交约需 4 分钟，建议放到后台跑。**本命令只有在用户明确批准这次 PR 生成及目标后才能执行，不是文档记录带来的自动授权**；在 DSH 中采用静默执行与日志，不连续弹出终端抢焦点。

先生成正确内容和按路径排除，二者缺一不可：

1. 在`main`上准备经过验证的必要 Web 变化的最低合集；**包声明、锁文件及入口名也要符合纯 Web 边界**。如果主分支仍残留 Android/Capacitor 专用依赖与打包命令，先按批准范围清理，而不能只删一个配置文件让锁文件继续带依赖。
2. Docker 只在 fork 保留。下列过滤只作用于新 PR 的索引内容，**不删除 `main` 的 Docker 文件**，与 fork 的 Linux Web/Docker 开发部署可以并存。
3. 一个提交只放它能证明的用户问题，无关配置、私人环境、额外框架和工具迭代先不要混入候选。


```powershell
git fetch origin --prune; git fetch fork --prune
if (git status --porcelain) { throw 'worktree not clean' }

git branch -f _upr main
$env:FILTER_BRANCH_SQUELCH_WARNING = '1'
git filter-branch -f --index-filter "git rm -r -q --cached --ignore-unmatch docs Dockerfile Dockerfile.dev docker-compose.yml docker-compose.dev.yml .dockerignore .devcontainer capacitor.config.ts scripts/ci/build-apk.yml" --prune-empty -- origin/main.._upr

# 校验 1：不含私有 docs/、Docker 和 Android 构建文件
(git ls-tree -r --name-only _upr -- docs Dockerfile Dockerfile.dev docker-compose.yml docker-compose.dev.yml .dockerignore .devcontainer capacitor.config.ts scripts/ci/build-apk.yml | Measure-Object).Count   # 必须为 0
# 校验 2：与 main 的差异只有已批准的排除内容
git diff --stat main _upr -- . ':(exclude)docs' ':(exclude)Dockerfile' ':(exclude)Dockerfile.dev' ':(exclude)docker-compose.yml' ':(exclude)docker-compose.dev.yml' ':(exclude).dockerignore' ':(exclude).devcontainer' ':(exclude)capacitor.config.ts' ':(exclude)scripts/ci/build-apk.yml' # 必须为空
# 校验 3：是否只在旧 upstream-pr 之上追加
git merge-base --is-ancestor fork/upstream-pr _upr; $LASTEXITCODE    # 0 = 可快进
```

过滤范围固定为 `origin/main.._upr`：只改写上游没有的提交，上游基线以下的历史不动。同样的输入总会得到同样的 SHA，所以只要 `main` 只是往后追加，新结果一定是旧 `upstream-pr` 的后代。**不能把此保证解释为可以重写已经推送的 `main` 或远程基线。**

除静态路径外，还要检查 `package.json` / `pnpm-lock.yaml` 没有残余 Capacitor 依赖，`cap:*` 入口没有残留；README 和 PR 候选文件里也不能继续提供 fork 私有 Docker 步骤、APK 构建方法或指向 fork 专用 `/docs` 的链接。不能只改文件名绕开交付范围。若新增别的 Docker 配置，需显式更新清单并仍保留对 fork 文件本身的要求。

上述排除针对 fork 新增的 Docker/Android 构建附加。若上游以后自行引入这类基础设施，应先核对维护者意图，不把本 fork 的清理反向套用到上游已有文件。 `--ignore-unmatch` 是为了兼容那些在 main 已移除或从未存在这些文件的历史，并不授权替上游删除既有功能。

**校验 3 不能为强推寻找借口**。出现不是祖先、目标分岔或本地手工整理历史时，先停下来结合 `main`、远程 `fork/upstream-pr` 与生成结果复核。推送前再次取得用户对具体远程/分支和最终 diff 的授权，不把已打开的 PR 后续更新视为默认许可。若 `upstream-pr` 已在独立 worktree 检出，也不能在主工作树用分支覆盖命令强行推进该分支：应先检查这个 worktree 的 pending 状态和准入边界，再选择可审查的更新方式，不能覆盖用户工作。

### 5. 推送 `upstream-pr`

```powershell
# 校验 3 为 0（常规情况）：普通推送，不强推
git push fork _upr:upstream-pr

# 校验 3 非 0（main 历史被改写，或上游 main 前进后 main 做了 rebase）：带租约强推
$old = git rev-parse fork/upstream-pr
git push --force-with-lease=upstream-pr:$old fork _upr:upstream-pr

# 收尾：同步本地分支、清理临时引用
git branch -f upstream-pr _upr
git update-ref -d refs/original/refs/heads/_upr
git branch -D _upr
```

### 6. 上游 PR

- **先核对 PR 的真实状态**：既有流程不能假设 #18 永远打开；当前已知 #18 为 CLOSED，不能照常自动更新。需要先确认是重开旧 PR，还是从当前上游基线另开新的 PR，并由用户决定具体目标与范围。
- **只有用户明确允许更新某个当前打开的 PR 时**，才向对应的 `fork/upstream-pr` 推送，并根据实际增量同步该 PR 说明；不能用“已有 PR”的名义把历史或 Docker、Android 构建附加机械追加进去。
- **没有打开的 PR 时**：

  ```powershell
  gh pr create --repo djkcyl/D.I.G.E. --base main --head VincentHDLee:upstream-pr --title "<标题>" --body-file <文件>
  ```

- PR 描述面向上游维护者：写用户可见的变化、兼容性（分享码 / 电网码是否保持向后兼容）和验收方式，不引用 `docs/` 路径。
- 推送后用 `gh pr checks <号> --repo djkcyl/D.I.G.E.` 查看 CI。显示 `no checks reported` 时，通常是上游需要批准来自 fork 的工作流运行，不代表失败。

## 三、特殊情况

| 情况 | 处理 |
| --- | --- |
| 上游 `origin/main` 前进（合并了 PR 或有新提交） | 先在 `main` 上同步上游（merge `origin/main` 优先，保留已推送历史）；再按第四步重新过滤。若选择 rebase，第五步必须走带租约强推，并在 PR 中说明 |
| 上游合并了 #18 | 以合并后的 `origin/main` 为新基线；下一轮 `origin/main.._upr` 只剩新提交。旧 PR 关闭后按第六步新开 |
| 某个提交只改 `docs/` | 过滤时整条消失（`--prune-empty`），属于预期行为。因此 `main` 领先 `origin/main` 的提交数会多于 `upstream-pr` |
| 只限本机开发环境的提交 | 除第四步已排除的 Docker/Android 外，端口、个人 LAN、HMR 主机等配置仍不能自动等同于纯 Web 功能。更新 `upstream-pr` 前必须核对专门交付清单并显式剔除 / 还原本机配置差异，不能照旧盲推。v1.12.0.2 的 `89724b2`（3001 / LAN / HMR，相关 `vite.config.ts`、`docker-compose.dev.yml`、根 README 差异）默认排除，见 handover 第十三节 |
| Docker 与 Android 构建附加 | Docker 留在 fork 开发与 Linux Web 部署，不进入上游。Android/Capacitor/SDK/APK 不作为上游交付要求，不另行生成原生工程凑验证。上游保留 PWA 与普通网页分享/离线能力；旧 URL 兼容不是重新引入原生打包的许可。 |
| 混合代码 + 文档，或有专门排除的提交 | 在独立 worktree 按清单从 `main` cherry-pick，排除纯文档及明确本机配置提交，再过滤 `docs/`。混合提交只允许在证明冲突全部位于 `docs/` 后删这些文档候选改动（中文路径先 `core.quotePath=false` 校验）；不能用 ours/theirs 吞掉代码冲突。最终必须确认旧上游是祖先、文档计数为 0、剩余差异逐项可解释。v1.12.1.0 已按此法完成 |
| 误在 `upstream-pr` 上手工提交 | 不建议在生成后的分支继续堆手工功能提交。不要推送或强推配平历史，应先按第四步从批准的 `main` 集合重新生成、复核祖先关系和目标差异。2026-11-30 本地手工纯 Web 整理 `7742382` 仅限核查，未推送，不自动成为向作者交付的下一 PR 基线。不能把本地纯 Web 整理与给上游直接提交的权限混为一谈。 |
| 本地 `main` 与远程分支已经分岔 | 记录偏好、取代码或分析并集不等于允许 merge、rebase、squash 或 force push。需另行明确同步任务和最终目标，先保留既有公开评审与本地工作树，不借文档更新顺手改写远程历史。 |
| 过滤结果里出现 `docs/` 文件 | 停止推送，检查是否有提交把 `docs` 改成其他大小写或路径 |
| 中途换模型 / 新话题接手 | 先读 `handover.md`、当前任务书、相关待议文档，再核对 `git status` 与基线 commit；有未提交实现但未写验收证据的，只能视为未完成。每个模块完成后即时回写文档，不能只把结论留在聊天里 |

## 四、一页速查

```text
方案(dev-history, 待审批) → 批准 → main 编码 → 本地全检查 → 提交 → 写回验收 → push fork main
→ 选最小 Web 变更 → 排除 docs/、Docker、Android 打包入口，检查依赖与 README
→ 校验目标文件与祖先关系 → 用户明确授权远程及分支后才推送 upstream-pr（常规快进）→ PR 自动更新 / 新开 PR
```
