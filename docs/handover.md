# D.I.G.E. 本地维护与 upstream 交接

> 本文件是**当前开发总文档**：先交代代码来源、可确认的 upstream 修复和双方差异，再保留原有技术说明。历史发布记录不是当前分支已经发布的承诺。

应用标记已按用户指定调整为 **dige@1.12.2**；此前内部功能轮次到 **v1.12.1.6**，不代表应用发布版本。[版本规则](dev-history/VERSIONING.md)。此前暂停的目标不因这些记录而被自动恢复。

## 现行接手顺序（2026-12-01）

- **先读[当前状态](CURRENT_STATE.md)**，核对当前实现提交、项目版本、自动验收与真实待办；**再用[架构说明](architecture.md)**核对模块关系与不变量。
- 本文继续保存上游来源、历史修复、用户反馈和各阶段验收。下文较早段落中的“当前”“待议”“尚未实施”“剩余事项”等词，只代表当时的阶段范围，**不能覆盖现行实现与最新合计 179/179、29 suites 的验收证据**。
- **`1.12.2` 已推送 fork/main，并完成本轮指定的线上分享验收。**正常分享、草稿协议往返与无法保真时可见拒绝分别取得实际证据，详见[发布与玩法边界任务书](dev-history/2026-12-01_v1.12.2_发布与玩法边界.md)和[汇总报告](../../.tmp-recovery/upstream-review/v1.12.2-release-online-summary.json)。后续 PWA 生命周期为 1.12.3 待办；上游专用分支、文件选择与 PR 须另行确认，不因旧候选自动开工。

## 本轮发布与后续边界（用户指定）

- **A：`1.12.2` fork/main 发布与线上分享验收**。沿用用户明确给定的应用版本，不以旧内部轮次或尚未分配的未来版本擅自替代。包含当前草稿附录、无解专用诊断、旧辅助预算保护和七天末端聚合修复，并为新版本提供生成于工具链的多语言公告。
- **B：`1.12.3 待办`**。把完整 PWA 生命周期作为独立后续功能轮：安装、首次离线打开、缓存升级、后台恢复、真实设备输入和性能。已有缓存/注册链不能被提前当作这些体验均已验收，详见[PWA 生命周期待办](dev-history/2026-12-01_v1.12.3_PWA生命周期_待办.md)。
- **C：高功率和不同蓝图场景的独立数据研究**。用户指出基地核心储电和已有至少 5%、正电量保护不能被写成普遍缺电困境；多池相位、不同武陵电池生产配比、地图共享设备压力和设备容量需要分开理解。当前参数 `100000 J`，可继续按实际蓝图检验相位与低谷。后续再讨论基于独立游戏数据的模型改良，不自动重构 solver。
- **上游预备（不是本轮发布内容）**。按用户要求另行准备 `v1.12.1` 专用交付候选和 `1.12.1 对 1.12` 的对比文章，研究如何发起合适的 PR。保留真实差异与来源，不自动更新原有 `fork/upstream-pr`，不自动公开 PR 或改写公开历史。

## 公开版本口径与 3001 显示修复（2026-12-01）

用户确认 fork 继续使用 **`v1.12.2`**。本地四位编号只保留为内部开发轮次，不直接写成公开应用、公共公告或 upstream 版本。

`src/components/layout/Header.tsx` 与 `src/main.tsx` 已统一通过 `src/config/version.ts` 从根 `package.json` 读取 `APP_VERSION`。旧的 Vite 启动时 `__APP_VERSION__` 注入及类型声明已移除。之前 dev server 保留旧定义、公告却热加载的混合显示，已改为同一运行时来源。实现提交 **`718f520`**，公开版本号保持 **`v1.12.2`**，不因修复再次递增版本。干净 main 生成 `index-MomWcO_h.js`，实际 PWA 构建清单及同源 Worker 已复核。

八语言公共公告的旧 `v1.12.1.0` 小节通过专用 CLI `changelog rename` 改为 **`v1.12.1`**，原条目与默认展开状态保留，没有伪造历史或重编内部任务版本。创建、追加、改名均限制公开版本为三位；四位创建、目标版本冲突、缺失源版本的拒绝路径也已实测。

在既有 Docker 3001 用隔离浏览器实际操作后，页头显示 **`v1.12.2`**，更新日志显示 **`v1.12.2 更新内容`** 和迁移后的 **`v1.12.1 更新内容`**，不再有 `v1.12.1.0`，且当前更新正文实际可见。[页面验收 JSON](../../.tmp-recovery/upstream-review/v1.12.2-local-version-ui-check.json)、[实际截图](../../.tmp-recovery/upstream-review/v1.12.2-local-3001-version-and-changelog.png)。未更换 Docker 或另启 HTTP 服务，未改用户日常浏览器资料。

### 正式环境版本确认

实现已追加发布到 fork/main。远端 quality 和 Cloudflare Pages 成功，HTTP 读取的入口与干净 main 的 `index-MomWcO_h.js` 一致。随后在本机 Chrome 中真实打开公开站，页头确认为 **`v1.12.2`**，公告中新、旧版本标题分别为 **`v1.12.2 更新内容`**、**`v1.12.1 更新内容`**，新发布说明可见，旧四位标题未再出现。[正式页面验收 JSON](../../.tmp-recovery/upstream-review/v1.12.2-cloudflare-version-ui-check.json)、[正式页面截图](../../.tmp-recovery/upstream-review/v1.12.2-cloudflare-version-ui.png)。日常浏览器资料未被读取或修改，启动的隔离浏览器和调试端口已回收。

## 混合电池按比例供能与混带输入（仅规划，未批准实现）

新需求见[混合电池比例供能与混带规划](dev-history/2026-12-01_混合电池比例供能与混带规划.md)。例子为中容武陵与高容武陵按 `1:1` 消耗、各自 `6/分` 的供给上限、`8515 W` 需求。

- 模型必须区分产量上限、实际消费和整数数量比例，不得把全部 `12/分` 或完整产量自动当实际消耗，不把 `48` 或其他规划默认值当成全地图设备压力规则。
- 当前单燃料池和 `multiFuelMode: "mixed"` 分支混编不能直接代表同一条固定比例混带。推荐使用显式混带供给组，记录两种电池、原始数量份额、供给上限、实际消耗和关联池成员；新结构仅为文档草案，不是已实现接口。
- 参考视频支持多种混带布局与自适应升/降档机制，另含优先高谷模式。它不等价于严格固定比例消费，也不提供全时段不断电或任意等差功率的证明。
- 视频中的 `900–5400`、`128 档`、`每档 41 功率`存在需要解释的范围关系，不能未经证据写成项目的通用步长；已保存封面和时间轴预览，不将游戏内 `EF...` 当作 DIGE 分享码。
- 开工前先确认：`8515 W` 是否包含基地基础功率；严格要求完整周期的物品数量比例，还是允许自适应优先级与比例误差。默认建议严格按完整周期数量比例求解，先验证中容 + 高容武陵一对，再扩展其他已知燃料对。
- 本轮仅新增私有开发文档和交接索引，**未修改应用实现、i18n、分享编码、应用公开版本或正在评审的 PR #21**。PWA 生命周期的既有待办不被此功能规划覆盖。

## 上游候选摘取与正式 PR 状态（已验证并发出 PR）

已从重新 fetch 的 `origin/main=21c2a0a` 建立独立工作树 `D:\SoftwareDevelopCase\.tmp-recovery\upstream-v1.12.1-next`，并完成本地分支 **`candidate/upstream-v1.12.1-next`** 的候选提交 **`43947e0`**。

- 摘取的是当前 fork 在 Web 侧已经验证的必要实现、CI 与回归，不包含 `README.md`、`docs/`、诊断目录和私有部署文件的改动；上游已有 README 原样保留。
- `src/config/site.ts` 已恢复上游的仓库、站点和外链边界，fork 的站点域名、端口/HMR 与部署标记不直接覆盖上游。`vite.config.ts` 只去除现行源已经不再使用的旧全局版本注入。
- 候选为 **91 个文件、12665 行新增、783 行删除**，包含较多功能和回归文件，不能把它称为一个小修复。建议上游按有限求解与矩阵、存档与分享、图表与时间窗、版本源与 CI 分组评审。
- 在候选目录独立安装依赖并验证：21 个 TS 回归文件 **179/179、29 suites、0 fail**，13 个自测脚本、八语言同步、两套 TypeScript 检查、Biome **185 files**、生产构建 **455 modules** 与 PWA 资源断言通过。[完整验证日志](../../.tmp-recovery/upstream-review/upstream-v1.12.1-next-validation.log)。
- `factory-designer` 的上游项目名保留；`1.12.2` 是本次准备评审的候选标记，不是上游已经发布的正式版本。原有 Node/pnpm 环境保持一致，锁文件没有漂移。
- 模块说明已按两段整理在[外置比较稿](../../.tmp-recovery/upstream-review/upstream-v1.12.1-next-comparison.md)，不与候选代码一起提交。
- 已推送 fork/upstream-v1.12.2-web 并创建到 djkcyl/D.I.G.E. main 的 [PR #21](https://github.com/djkcyl/D.I.G.E./pull/21)。PR 为 open、非 draft；[quality](https://github.com/djkcyl/D.I.G.E./actions/runs/46645627252) 返回 completed/success。**未改写旧 upstream-pr、fork/main 或既有公开历史，未执行合并，也未创建上游标签。** 后续评审与是否接受由上游维护者决定，不把 mergeable=true 当作已获认可。

## 用户工作焦点保护：立即生效

- **解除“停止命令”限制，但静默红线不变（2026-12-01）。** 真正原因不是权限不足，而是宿主没有可继承控制台时，工具外层的 cmd / PowerShell 可能创建可见窗口；内层 `silent-run.ps1` 只能作用于它创建的子进程，不能自动修复外层宿主。实际在工作的 DSH Profile 安装并启用第三方 `dsh-silent-pwsh` 0.1.0、重启后，用户亲自确认最小指令没有再出现黑窗，因而恢复常规指令使用。插件安装和最小验证不等于整套构建验收已经通过，后续仍区分实际日志与人工证据。迁移本约定时须在新工作区的实际 Profile 重装、重启、重新验证，详见[顶层约定](<../../AGENTS.md>)。
- **曾被取消的集合验收不计入通过证据。**此前各实现的专项通过仍有效，但不替代本轮全仓合并后的最终检查。当时未提交的功能改动与测试随后已本地提交，未推送，也不擅自清理工作区、`.snow/`、日志或临时目录。
- **自动浏览器验收已由用户重新确认。**用户明确指出，能够由代理自动测试的界面操作不应继续交给用户手动做。现改为在具备合适通道时，直接以隔离 headless Edge/CDP 操作真实 DOM、录制 Worker 消息、读取真实 Chart.js 数据并保存截图，而不是假定只有人工才能验收。日常浏览器配置和存档不被清空，自启动探针及调试端口结束时要回收；拿不到原生证据的悬停等场景，保留为工具/环境限制，不能伪造结果或一律转为人工必办项。
- 静默验证已经完成：插件重启后，用户确认最小指令无黑窗并恢复开发。全套自动检查的最终结果见下方本轮记录；此前取消的进程不作为最新通过证据，也未再启动实体网页服务。

## v1.12.1.6 同轮返修：七天时间图末端取样口径已修复，Agent已完成指定浏览器验收

- **用户的3001实测（2026-12-01）**：普通计算与手动选格符合当前场景预期；空白/零投料、真实燃料及启停状态在当前页面编辑中正常。这只覆盖已操作场景，不等同于存档持久化、链接分享往返或线上 PWA验收。
- **定位的问题**：「时间显示 + 七天」的右端总功率及池线出现孤立异常跳变。根因是原 `summarize()` 对最后一点另调 `sampleAt()`，把单个边界瞬时值接入本来属于桶均值/低谷/燃烧存在性的近似曲线。它不是游戏全局功率或求解器出错的证据。
- **局部修复**：时间模式的末端点也沿用最后一个桶的同一聚合器；周期显示原拼接端点、原数组、1000 点上限、参数选择和求解均不改。实现提交 `0adfa95 fix(chart): aggregate time window endpoints`，本地未推送。
- **自动证据**：新反例从旧实现输出 `13000`、末桶应有均值 `10400`，变为通过；图表专项 **8/8**；真实 `FactoryDesigner`、目标9655W共5个候选复算末端与各自末桶均值均相符。完整自动检查：21个TS文件 **179/179（29 suites）、0 fail**、12个既有脚本、类型/lint、生产构建及 build 后资源断言均通过。入口 `index-mlDOu5d0.js`，PWA **28 entries / 1565.58 KiB**。[修复与证据](dev-history/2026-12-01_七天窗口末端取样口径修复.md)。
- **代理实测（指定3001流程）**：使用隔离 headless Edge 真实输入、CDP按钮、Worker消息和截图验证，普通计算与格位保持通过，六档切换未导致额外线程创建或再次求解。选择高容武陵电池、空白投料、关闭池总开关及0台常驻行，刷新该隔离页面后，燃料、空白投料、关闭状态及0台均保留，且实际生成 `dige_grid_profiles_v1`。[草稿验收JSON](../../.tmp-recovery/upstream-review/agent-draft-acceptance.json)、[恢复截图](../../.tmp-recovery/upstream-review/agent-draft-after-reload.png)。
- **实际七天曲线核对**：在真实3001页面直接读取 Chart.js，看到末端同桶均值为 `5998.675496688742`，实际末端值相同，差值为 **0**；原始点列保持 1000 点，末端值与末桶均值一致，图形没有之前的孤立突刺。[末端证据JSON](../../.tmp-recovery/upstream-review/frontend-smoke-ui-final-result.json)、[实际图](../../.tmp-recovery/upstream-review/frontend-smoke-agent-seven-day-endpoint.png)。
- **悬停限制**：本轮对 `Input.dispatchMouseEvent` 的实际鼠标移动未留下原生画布轨迹，`trace=[]`，`opacity=0`，`active=[]`，尽管悬浮详情开关为 true。此工具通道的测量不等于 tooltip 行为验收通过，也不冒充已实际看到 tooltip。交互能力仍只认证到明确取得证据的普通页面操作与曲线数值，未让本机浏览器或用户代为完成人工验收。其余正式发布、真实安装升级、线上分享及实际游戏曲线另行在相应环境核验。

## v1.12.1.6 本地实现与自动检查已完成

- **恢复方式（2026-12-01）**：用户安装并启用了 `dsh-silent-pwsh`，重启后亲自确认最小指令通过且没有黑窗，随后明确解除指令使用限制。常规测试可以恢复，但静默要求没有取消；被取消的动作以及此前未输出的最终日志仍不能算通过。
- **当前持续分支**：`integrate/upstream-v1.12.1`；本轮实现与测试已在本地提交为 `8fe7dc6`，实施基线为 `b2d36fd`。已发布的 `fork/main` 保持 `16e3414`，本轮未推送。

- **本轮实施基线**：`b2d36fd`；实现提交为 `8fe7dc6`，远端 `fork/main` 保持 `16e3414`，本轮未推送。约定保留 `.snow/` 和诊断目录、日志，不纳入实现提交。
- **分享草稿/空配置**：审查如何在尾部追加可选 presence 信息，保住零投料配置、零台数草稿与显式 `oscPools: []`，同时不放宽保真拒绝、不改变旧布局、燃料下标或四槽限制。原始ID和任意未登记字段仍不等同无损合同。
- **未仿真提示与旧预算**：只有 `allRemoved && unsimulated === total && total > 0 && requiredWaste <= 0` 时使用专用未仿真原因。旧导出降档辅助路径增加默认最多18次（initial+最多17次）和8秒共享绝对deadline，过期停止，不盲启用400次，不重置步骤预算，也不硬插同步求解中。
- **当前界面验收分工**：常规计算、选格和六档切换已由代理经隔离浏览器真实交互验证；空白/零投料、真实燃料、启停状态及零台数草稿则已验证隔离页面的刷新恢复，并保存实际截图。正式 PWA、真机、线上分享与真实游戏曲线另按相应环境验收，不把缓存资源覆盖冒充为其已通过。具体证据与当前悬停限制见[当前状态](CURRENT_STATE.md)。
- **本轮较早功能实现的自动验收（2026-12-01，七天末端修复前）**：八语言各 **348 keys**、两套 typecheck、**184 files** lint、12 个既有脚本、21 个 TS 文件 **178/178（29 suites）、0 fail** 全部通过；生产构建 453 modules 成功，资源断言确认 `index-WdxdIo-C.js`、`factoryDesigner.worker-AKhY1LVF.js`、7 张燃料图和 2 个图标，预缓存 **28 entries / 1565.53 KiB**。实际日志：[21文件与lint](../../.tmp-recovery/upstream-review/v1.12.1.6-lint-and-all-typescript.log)、[12个脚本与构建](../../.tmp-recovery/upstream-review/v1.12.1.6-scripts-and-build.log)。
- **实现留在本地**：源码、测试与 CI 合流提交为 `8fe7dc6`，未推送 fork/main，未创建上游 PR。另复核补上无活动池超过绝对截止点的返回标记，预算专项实测 **11/11**。不把这轮实现外推成全部浏览器、新旧客户端都支持新草稿，或实际游戏相位、设备预算和功率模型已经验证。
- **剩余外部证据**：分享线上测试留给用户指定的 `1.12.1.n` fork/main + Cloudflare；PWA安装升级、真机，以及多池相位和游戏物理模型三方对照仍需要人工/线上/游戏内证据。

任务总入口：[全量代理可执行事项收口方案](dev-history/2026-12-01_全量代理可执行事项收口方案.md)。

## v1.12.1.5 分享编码准入与保真性防呆：已部署·正常分享验收通过

- **选择依据**：优先修分享编码把有效燃料替换为另一种燃料、或丢失被实际消费的覆盖值后仍成功出码的问题。它最贴近本轮自定义震荡池及链接分享的实测路径，且不必先扩协议或改界面。
- **技术定位**：在 `encodeShareParams()` 原有链之前增加只读保真校验；无法证明保真时沿用 `null` 与现有分享失败提示。保持字段布局、燃料下标、旧链接、求解预算和默认池偏好不变。
- **明确不做**：零投料 / 零台数草稿的协议扩展、决策盘或红绿灯、曲线与物理模型、上游 PR、应用版本及新部署均不在本轮自动展开范围。
- **实现与自动验收**：已本地提交 **`9c79ab0 fix(share): reject unpreserved configuration`**，只在编码前增加只读校验，公共 API、协议布局、解码、UI 和求解不变。19 个 TS 文件 **151/151、28 suites**、181 files Biome、12 脚本及 PWA 构建全过。两段真实样本均复原为 **5985W**；第一段的 wulingHigh 池为 **1.5/分、锁定**，第二段无池，当前再编码关键参数均一致。
- **部署证据（2026-12-01）**：`main` 快进到 `7ab1c1e` 后，指定 `fork/main` 普通推送并 fetch 核对同 SHA。GitHub [quality 46574481687](https://github.com/VincentHDLee/D.I.G.E./actions/runs/46574481687) 和 Cloudflare Pages 均成功；本次[预览站](https://733848c4.dige-2st.pages.dev)与[正式站](https://dige-2st.pages.dev/)实际返回 `index-9jdu3bFq.js`，与 `main` 构建一致，预缓存 **28 entries / 1559.80 KiB**。分享人工验收仍仅记待线上实测。
- **用户线上验收（2026-12-01）**：用户确认正常出图、算电没有问题并要求标记通过。截图（附件 SHA-256：`1cae26b376f7d364a724095c159d701cb68dbc550f79830b0ff73b45e125d36c`）显示正式站分享会话、目标 **5985W**、当前 **6600W**、最低电量 **100%** 及自定义震荡池配置，可见「分享会话 / 保存至本地」入口。这证明正常带震荡池的分享、算电和图表展示在该用户场景通过；不扩写为异常配置失败提示、全平台或官方游戏蓝图导入已验收，也不替代真实游戏曲线对照。
- **用户纠正与待测环境**：既定 `dige-dev` 为 `3001 → 5173`，已核验正在运行；本轮额外开的 `4173` 已停止且端口释放，未停止、重启或替换用户容器。正常分享、系统分享入口及坏配置的失败提示，**仅记为待 Cloudflare 部署后人工实测**，不把本机 URL 检查、构建成功或样本 decode 当作分享验收通过。

具体实施方案：[分享编码准入与保真性防呆](dev-history/2026-12-01_v1.12.1.5_分享编码准入与保真性防呆方案.md)。

## 后续统一网页验证：只经 Docker 3001；分享留到四位功能版本

- **普通网页实测**使用用户现有的 `dige-dev`：宿主 `3001` 映射容器 `5173`，已由代理核对容器运行中且 `http://127.0.0.1:3001/?lang=zh` 返回 HTTP 200。不启动、重启或替换该容器，也不再单独启动实体 `pnpm dev`/`pnpm preview` 网页服务。
- **代理负责自动检查**：既有回归、类型、lint、生产构建和 PWA 构建清单。自动检查优先发现可重复问题；需要真实界面验证时，优先在隔离浏览器中直接操作真实控件，收集真实 Worker 消息、Chart.js 数据和截图；不用 mock 结果或伪造 DOM 补齐验证。临时测试和探针结束后关闭自启动进程及调试端口，不另留 HTTP 应用服务。证据不足的悬停、真机、线上和游戏内场景单独报告环境限制，不把无法自动化等同于一概由用户补测。具体实测范围见[当前状态](CURRENT_STATE.md)。
- **PWA 不混环境**：`vite.config.ts` 的开发模式不是生产 PWA 离线环境。构建清单只证明入口、真实 Worker、manifest 和燃料图片被列入预缓存，不证明离线安装、实际缓存更新或正式分享功能已通过。
- **分享专项留到后面**：实际复制链接、系统分享、导入及异常提示，集中到用户指定的 `1.12.1.n` fork/main 发布和 Cloudflare 阶段统一验收。`n` 由用户在发布时确定，维护检查不自动推版本号、推送 fork/main 或创建上游 PR。
- **本次自动验收（2026-12-01）**：工程提交 `c82d144` 已补齐构建后的 PWA 资源自测并注册 CI，产品逻辑不变。两套 typecheck、**182 files** lint、12 个既有脚本、19 个 TS 文件 **151/151（28 suites）**、完成构建及 build 后资源断言均通过。入口为 `index-DEElTXIi.js`，PWA **28 entries / 1561.81 KiB**，包含 1 个真实计算 Worker、2 个图标与 7 张燃料 WebP。完整证据见[验收日志](../../.tmp-recovery/upstream-review/v1.12.1.5-docker-pwa-validation-final-utf8.log)。这只证明构建资源覆盖，不是正式离线安装、升级或分享验收通过。
- **保留既有档案与浏览器数据**：4173 已核实没有监听进程且直接请求不可达，不为消除浏览器里可能存在的缓存页面而擅自清空全部站点资料。线上正常分享已通过的用户验收仍继续有效，未覆盖的异常场景单独保留。

实施文档：[网页预审与 PWA 缓存验收](dev-history/2026-12-01_Docker网页预审与PWA缓存验收.md)。

## v1.12.1.4 存档 / 导入归一化：已部署，本地存档与链接验收通过

- 当前持续分支为 `integrate/upstream-v1.12.1`；开工基线 `bf11594`，实现提交 **`0c8f7d9 fix(profile): normalize stored and imported parameters`**。应用版本保持 **`1.12.1.0`**，第四位仅为本轮文档编号。
- **部署证据（2026-12-01）**：`05630c4` 合入 `main` 并普通推送至 `fork/main`，推送后远端 SHA 与本地一致。GitHub [quality 46565024301](https://github.com/VincentHDLee/D.I.G.E./actions/runs/46565024301) 与 Cloudflare Pages check 均成功；本次[预览站](https://c1b294ec.dige-2st.pages.dev)和[正式站](https://dige-2st.pages.dev/)实际 HTML 均返回 `index-BS8etHqN.js`，与合流工作树生产构建一致。`main` 构建为 452 modules、PWA **28 entries / 1558.71 KiB**。
- **用户实测（2026-12-01）**：本地存档与链接分享通过，自定义震荡池相关行为和表现符合预期；复制链接可用，系统分享可拉起浏览器工具。DIGE 是本项目自定义参数码，JSON / 图片展示分流器＋汇流器的摆法，供玩家参照铺设，**不是官方游戏可直接导入的蓝图格式**，边界按用户确认记录。
- `profileParams.ts` 统一启动、显式导入与本地存储的参数归一化；`profileStorage.ts` 保留根 / 单档 / 各已知嵌套层的扩展键和同型版本号。缺失或重复 ID 有确定性收尾，缺省池不再共享数组 / 对象引用。
- 修复异常池容器进入求解器 `.entries()` 的复现；逐条滤掉不可读项但保留其余有效配置。`count=0` 草稿、设备零 / 负原值、合法宽设备 `80/130`、未锁定投料精度和未知燃料 ID 均不在存储层改写业务含义。求解器仍采用既有设备预算和锁定十分位规则。
- 自动证据：Node `24.21.0` / pnpm `9.13.0`；八语言各 **346 keys**、两套 typecheck、**180 files** Biome、**12 个脚本**、18 个 TS 文件 **136/136（28 suites）**及 PWA 生产构建全部通过。预缓存 **28 entries / 1560.72 KiB**。[完整日志](../../.tmp-recovery/upstream-review/v1.12.1.4-profile-normalization-validation.log)。
- 用户已在本轮部署页验收本地存档、链接分享及自定义震荡池表现；复制链接及系统分享入口按预期工作。未提供设备 / 浏览器清单，不能外推为全平台或官方游戏蓝图导入验收；Node 22 未在本轮单独重验。
- 审查中先出现设备值夹幅和零台数草稿被删的初版增量，已返修并补回归后才验收。分享零投料槽、额外燃料覆盖和不支持燃料列入[独立待议](dev-history/2026-12-01_分享导入有损边界_待议.md)，**尚未实施**，不得写成本轮分享已解决。

方案与全过程证据：[存档 / 导入归一化与兼容迁移](dev-history/2026-12-01_v1.12.1.4_存档导入归一化与迁移方案.md)。

## 较早阶段的新话题入口（历史快照）

**首读：[新话题交接：已发布主线、保留约束与下一模块选择](dev-history/2026-12-01_新话题交接_后续功能模块.md)。** 该文集中整理当前分支、远端发布状态、源码边界、目录和不继续扩展的原则，优先于本文件中的旧过程记录。

- 已核验：日常开发 `integrate/upstream-v1.12.1` 为 `e01a24c`，远端 fork `main` 为 `6f150d7`，本地 main 文档提交为 `8234681`。Cloudflare 和服务资源 `index-Cg9QImYB.js` 已核对，GitHub `quality` 已通过。
- 应用仍为 **dige@1.12.1.0**，不外扩为新四位版本。当前基线为 17 个 TypeScript 文件、121/121、28 suites、0 fail，在 Node 22 和 Node 24 两侧都完成过对照。
- **下一话题默认建议目录是存档 / 导入归一化与兼容迁移**；另一个候选是当前方案摘要附近的短红绿灯。它们都只是待选边界，不是已批准要展开的下一步。
- 请在新话题先读入口和实际 `git status`，再按“提出方案 → 审核 → 局部实现 → 验收”的方式继续。不要自动续用旧候选或把 `fork/upstream-pr` 当作可更新目标。

## 集成起点与代码来源（历史快照）

| 项 | 本文统一口径 |
| --- | --- |
| 核验的 upstream | [v1.12.1](https://github.com/djkcyl/D.I.G.E./releases/tag/v1.12.1)，`21c2a0a1f1b98ebe5f494ee8cff756c40d770f79`，即本地 tag `upstream-v1.12.1` |
| upstream 功能整合 | [PR #19](https://github.com/djkcyl/D.I.G.E./pull/19)，`ce8c9e11c9e522c4c68c98a995c7503826b073c5` |
| upstream 发布与修复 | [PR #20](https://github.com/djkcyl/D.I.G.E./pull/20)，`21c2a0a`；包含 `03b565f` 的移动端/PWA/诊断完善和 `e53c271` 的依赖修复 |
| 本地分支 / 合入 | `integrate/upstream-v1.12.1` / `2d40e80` |
| 本地后续功能 | `c2003f0`：有界渐进出解及客户端生命周期 |
| 已核对的后续验收节点 | `3e48cbc`：生产 PWA 的已缓存离线重开与实际 Worker 计算；临时预览已关闭 |
| 本次文档工作 | 对 upstream 修复、后续本地实现与过时说明统一校准；不再另起一个同样内容的报告替代本文 |
| 分支边界 | **未推送、未发布新的 PR 或版本，没有把 `fork/upstream-pr` 当作已经更新的目标** |

历史关系：`#18` 是 CLOSED，不是直接的 MERGED，不能写成“完全拒绝”，也不能写成“正常合并”。相关改进通过 #19 与 #20 进入上游。原始 `main=e1c4d38` 和合并前的 `a7a60e2` 保留作回看锚点。

## 本轮合流与候选验证（2026-11-30）

- 已验证 Web 功能合入 `main=4dc0437`，无冲突，fork 自己的 Docker 继续保留。
- 合流后的 **12 个脚本、16 个 TypeScript 文件（116/116）、typecheck、lint、八语言同步和 PWA 构建**均通过。
- 独立候选在 `review/upstream-v1.12.1-web`，收尾提交 `0bbc5ed`；过滤私有 docs、Docker 和 Android 构建内容后另外完成类型、lint、PWA 构建验证，**未推送或改写现有 PR**。
- 新偏好/锁定字段的实际旧上游解码对照通过：旧读取器保持原目标功率、燃料、投料与电池/窗口数据，不会臆造新锁定语义；非整数锁定仍遵循十分位输入精度。
- **候选约 84 个文件，不能因文档过滤就称为小 PR**。如果未来提出上游 PR，仍需用户先选具体模块与范围并完成对应增量审查；#18 已 CLOSED，旧 `upstream-pr` 也不是本候选的自然祖先。
- 红绿灯离开决策与摘要的问题仍为**中级待议**。用户手动确认手机当前体验，没有因此允许移动布局或改建求解模型；真实游戏相位、低谷电量和设备预算仍未验收。

详见[分支整合与纯 Web 候选验证](dev-history/2026-11-30_分支整合与上游候选验证.md)。

## 本次只允许的本地修整（2026-11-30）

- 用户已选择：**先做本地修整，暂不提交上游**。本轮不预定新版本、不推 `fork/main`、不删除远端旧分支，也不擅自组建单独上游包。
- `1129d00`：分享原值和非法输入的小修。合法设备上限 80/130 能沿分享原值保留，负值/NaN 等非法投料重新按上游语义拒绝；独立锁定投料仍按十分位处理。添加了两项回归，实际旧解码器对照也已验证双向读取。没有修改模拟模型、统一预算或默认池偏好。
- 低容谷地电池的用户截图已确认 **220W、40s**，与现有燃料口径一致；不将该规格图冒充整周期谷值曲线证明。
- `5606e59`：仅移除三个没有实际引用的直接开发依赖，用 PNPM 同步锁文件。离线冻结安装、类型检查、lint 和 Web/PWA 构建均已通过，核心运行时、版本号、Node/pnpm 都未升级，也没有删除整个依赖树或改动界面和求解。依赖审计仍为 1 low、4 moderate，未声称风险全部消失。完整统一验收已通过：12 个自测脚本、16 个 TypeScript 回归文件共 118/118，类型、lint、八语言、冻结安装和 Web/PWA 构建均无误。这里只是本地自动验收完成，尚未推 fork/main 或发布新版本。

详见[本次模块、解码器和修整记录](dev-history/2026-11-30_上游模块拆分与解码器对照_待审.md)。

## 候选比较顺序修复（2026-12-01）

- `c4c94c2`：修复 `compareSolutions` 的近似容差破坏传递性，导致 Node 22、24 的同格选择次序不一致。比较用 waste 按 5W 档归一；其余 splitter、分支数、副燃料率与方差优先级保持，**同分时才用现有候选签名收尾**。
- 这不是额外搜索、算法加速或电量计算取整：工厂输出、Worker、共享 8 秒/18 次预算、投料与实际仿真不受影响。右上纯常驻特权、右下废格仍保留。
- Node 24 与现有 Node 22.23.2 容器都完成了 **17 个 TypeScript 文件中的 121/121、28 suites、0 fail**。全部 12 自测脚本、类型、lint、八语言、冻结安装、PWA 构建也已通过。
- 测试还区分了“全集已最优”与“渐进过程真实收到增量”：初始片段需要有限已有状态，不能为了制造更新而放宽旧的严格优选条件。没有伪造候选、功率或跳过回归。
- 已完成合流与快进推送：主线 `d0ca353`，最终修复记录 `6f150d7`。`main` 生产构建与所有本地检查通过；GitHub `quality` 对当前 HEAD 返回 success，Cloudflare Pages check 也为 success，实际线上入口与本地验证产物 `index-Cg9QImYB.js` 一致。
- 定向结果不再仅作为本地最好情况记录：Node 24 和 Node 22 均完成 17 个 TypeScript 文件、121/121、28 suites、0 fail 的完整对照。源码匹配验证、当前网页发布和版本号之间的区别仍然保留；应用版本仍为 1.12.1.0。
- 后续模块按配置存档/导入、分享、方案与图表、提示布局、有限求解、发布与维护分别审阅，不自动同时开工。相比扩大模型或搜索，更优先保证已交付路径的兼容、确定性和可验收性。
- 上游 PR 继续不创建、不修改；红绿灯位置仍为中级待议。

详见[候选比较顺序稳定化方案](dev-history/2026-11-30_候选比较顺序稳定化_待审批.md)及提交 `c4c94c2`。

## upstream 中能够由代码确认的修复

以下按实际提交和当前函数核对，而不是将 release 标题中的“fix”一概算作上游原创。部分修改本身吸收了我方此前的贡献，已尽可能标出所在提交。

| 问题与修复性质 | 实际代码证据 | 本地处理与边界 |
| --- | --- | --- |
| **分享精度和高位位域错误**：让投料值只剩十分位、常驻数量受较窄槽位限制；新增高位字段时 `1 << bits` 不适合 32 位上限计算 | `d4e24dc` 将 `maxValueFromBits` 改为 `2 ** bits - 1`，增加 `_wideConfig`；[`shareParams.ts`](../src/utils/shareParams.ts#L548-L614) 中追加 Float64 two-word 投料、53 位池设备和常驻计数扩展 | 保留仅追加的扩展及旧字段兼容读取：`maxWasteWide` 超过 1200 时恢复大值；默认旧槽仍对应 `maxWaste=1000、minBatteryPercent=5、maxBranches=4`。传递精度不等于已经支持任意非 0.1 求解精度 |
| **调整后仍拿旧输入解释结果** | 决策盘、热能池、图表和蓝图使用 `effectiveParams` 优先于原始输入，参见 [`SolutionList.tsx`](../src/components/solution/SolutionList.tsx#L204-L210) | 延续实际调整参数；`wasteRelax` 只影响冗余上限，不随意重置池投料。池图应读取结果中的参数/分段，不再对原始输入重复计算同一结果 |
| **投料边界、计划过长与调整链异常隐匿** | upstream 的 `2f0a269` 限幅以及 `67c794c` 的规划/仿真融合保留已有满速带与有限步长；`03b565f` 在 App 将 `payload.poolAdjust?.error` 交给 `diagnoseNoSolution` | 保留原首解即停、8 秒共享边界和 `initial + 最多17步 = 18` 的上限。异常可以与真实无解区分；有限调整不等于跨全部档位的全局最优 |
| **PWA 定时检查依赖错误的调用入口** | [`pwa.ts`](../src/pwa.ts#L23-L30)：从固定间隔调用 `updateSW(false)` 改为在 `onRegisteredSW` 取得实际 `registration` 后调 `registration.update()`，离线时跳过，失败保留告警 | 保留明确注册链路 [`main.tsx`](../src/main.tsx#L7-L34) → `initPWA()`。本地已实际确认 active/controlled，不把“定时检查正确”扩大为正式版本升级已完成 |
| **WebP 燃料图片没有进入离线预缓存** | [`vite.config.ts`](../vite.config.ts#L83-L90) 的 Workbox `globPatterns` 增加 `webp` | 预缓存保留 `js/css/html/ico/png/webp/svg/woff2/json`；这是缓存覆盖修复，不只是增加功能 |
| **决策盘遮挡分享弹窗及不必要的背景阻断** | `03b565f` 将旧的 `z-[60]`、全屏遮罩/背景模糊换为 `z-40` 的不全屏浮盘，增加拖动/居中和共用尺寸边界 | [`DecisionMatrixModal.tsx`](../src/components/solution/SudokuDecisionMatrix/DecisionMatrixModal.tsx) 保留此修复，并使用共用 `useDraggablePanel`。触碰/收回/关闭仍按既有语义；这是实际的层级可用性修复 |
| **构建处理路径的依赖安全风险** | `e53c271` 更新 React Vite plugin、`vite-plugin-pwa`、Workbox，并增加 Babel、brace-expansion、browserslist、minimatch、picomatch、postcss、source-map-js 的定点 overrides | 采用修复后的 Web 依赖，`dige@1.12.1.0` 保持不变；已移除 Capacitor/Android 打包及其依赖，参见[package.json](../package.json)。后续合并审计为 **1 low、4 moderate，0 high、0 critical**，不是“所有风险清零” |

另有 upstream 原有的 `workerRef.current` 身份/清理保护，持续保留。**不把它无依据归入 `03b565f` 新修复，也不把我方后来的渐进协议扩展冒充 upstream 已经具备。** 当前 `workerRef` 检查是后续完整生命周期的重要基础，而不是这期总结的优化重点。

## 哪些不能简单归为 upstream 修 bug

- **游戏 1.7 燃料、热能池、多存档、3×3 决策盘和主题扩展**是功能/结构调整；只有其具体错误才归修复。
- **完整联合事件仿真 / 有理数周期**是另一种实现与采样路径。当前保留了本地完整 `precise*`、池段和负相位窗口，**没有把上游的完整状态机和本地另一条仿真路径混用**。它是否整体替换以及游戏时序差异，仍需专项核对。
- **跨池、跨分支总设备按 48 扣减**不是已经无争议的修复。`5965W / wulingHigh 池 0.5/分 / 100 kJ` 的既有核验中，上游同参数直接求解为 0；如果把池约 21 台设备后的总量仅给分支 27，会排掉本地已有候选。分支阈值扩大时本地可得到低电量候选。**候选消失本身不能证明哪一方的物理规则正确**，需要游戏结构/电量证据。
- **本地保留分池预算增强**：先扣各池满速带、`remaining > 0` 才匹配余量分支，最后复核单池设备费用；不能把普通的缺省 `deviceLimit → 48` 解释为重新把整条生产线所有设备强行压进全局 48。详见[整合差异与实测](dev-history/2026-11-30_upstream_v1.12.1_代码整合与差异核验.md)。
- **站点、canonical、Docker、本机端口、部署头和本 fork 文档**是部署/维护约定。Capacitor/Android 打包已去除，Web/PWA 和普通链接兼容回落保留，旧分享 URL 不再是原生运行依赖。没有机械采用 upstream 的 `public/_headers`、`public/_redirects` 删除选择；也没有把上游 `dige.aunly.cn` 覆盖本地的 `https://dige-2st.pages.dev`。

## 本地后续实现与已验证事项（简表）

- `c2003f0` 在既有共享预算及池调整链之上增加了可选渐进消息：**首解 → 有限增量 → 明确结束**。总尝试最多 18（已包含原链）；无并发搜索池，没有承诺 8 秒精确墙钟中断或全场景最优。
- 已验证 legacy 单次结果、真实首解和增量、取消、空解、预算停止、用户格位选择和输入版本；固定参数中曾得到 **1 → 7 个有效解**的受限扩展。用户选中的格位置不因排序变化而丢失，同格内容仍可变得更优。[渐进实现与证据](dev-history/2026-11-29_v1.12.1.2_有界渐进式出解方案.md)。
- 保留周期 / 时间显示、原始日志、负相位、缩放和现有矩阵排序/死格。**按用户否决，取点拟合、全周期/额外区间均值替换已经撤销**。
- 已实际模拟触控验证拖动、外点不关窗和窄视口关闭按钮；它们不是手机实机验证。[选格与触控记录](dev-history/2026-11-30_v1.12.1.2_渐进选择与取消补充验收.md)。
- 曾用实际 `serviceWorker.active`、缓存 Worker 文件及真实 `ERR_INTERNET_DISCONNECTED`，验证生产页面在缓存后离线导航并计算。这是**已缓存离线可用**，尚未覆盖首次无网安装或正式升级提示。临时本机预览已经停止。[离线验证](dev-history/2026-11-30_v1.12.1.2_离线重开补充验收.md)。

### 本轮界面模块状态

- 时间选择已完成实现与桌面浏览器验证：六档始终可见、点档位即进入时间显示，切回周期后仍保留；键盘操作和窄屏换行都不会增加求解请求。外部 `time-buttons-evidence.json` / `time-buttons-320.png`。它不是真机验收。
- 自定义池偏好模块另在验证：用户可选“优先使用”，默认不改变既有选择；对确实保留池的结果说明代价，不伪造全周期覆盖或强制可用。

## 较早阶段的验证基线和待办（历史快照）

此前 `v1.12.1.0` 的发布验收、`PR #18` 待审状态是历史记录，不能覆盖现在的 CLOSED 状态或本地未发布分支。

- 对当前功能实现：12 个自测脚本、15 个 TypeScript 文件 **109/109（27 suites）**，类型、lint、语言同步和生产构建已通过。这个数值对应后来的功能提交，**不能覆盖早期合并报告只能记 102/102 的时间顺序**。
- 本次正文整合时重新执行了 `pnpm run i18n translate`：**8 种语言，各 336 keys**，全部同步。现有文档残留的 **337 keys** 应改为 **336**；无需改变任何 locale。
- 完整联合事件仿真、跨分支总设备预算的物理含义、任意非 0.1 投料的求解精度仍待专项处理。旧兼容降档路径仍非生产 Worker 主路。此处当时要求若重新启用须先补共享预算；该前置要求现已落实为总 18 次尝试和 8 秒绝对截止，不能再把旧导出的 400 次常量当成当前默认调用语义。
- **真实手机操作/性能、真机 PWA 安装与离线、实际游戏功率和电池曲线对照，尚未完成。** 临时本机浏览器的离线能力、桌面触控和自动回归均不能代替这些验收。后续恢复时应先补齐实际验收证据，而不是继续扩展搜索算法。
- 已在本机查看 PATH、工具目录和 Android 环境变量，尚未找到可用的 ADB 接入；Remote Harness 主机列表为空。有 Capacitor 配置，但没有本地 `android/app/src/main/AndroidManifest.xml` 可直接用于真机构建核验。**这只能说明当前接入路径还没有就绪，不代表手机本身不存在；也没有生成 Android 包。**
## 一、仓库状态

| 项 | 值 |
| --- | --- |
| 上游仓库 | `https://github.com/djkcyl/D.I.G.E.`。早期 fork 共源基础 `2b454a5`（游戏 1.5 之前）；本次对接的发布为 v1.12.1 / `21c2a0a`，不再将旧共源基线写成最新 upstream 状态 |
| 本项目 | `https://github.com/VincentHDLee/D.I.G.E.` |
| `package.json` | `dige@1.12.1.0` |
| 演示站 | Cloudflare Pages 静态部署，构建命令 `pnpm build`，产物 `dist` |
| Docker 开发环境 | 宿主 `3001` → 容器 `5173`；本开发机真机入口 `http://192.168.1.100:3001`；本机 `pnpm dev` 仍为 3000。提交 `89724b2` |

分支：

| 分支 | 用途 |
| --- | --- |
| `main` | 开发主干，也是部署源 |
| `upstream-pr` | 上游 [PR #18](https://github.com/djkcyl/D.I.G.E./pull/18) 的源分支：由 `main` 过滤掉 `docs/` 机械生成，**只带代码、README、CI，不带 `docs/`，禁止手工提交** |
| `archive/*`（tag） | 历史分支归档：`feature-input-rate-limiter`（原 PR #17，已关闭）、`chore-dev-selftests-2026-08-17`（M1/M2/M3/OOM/limiter 时期自测脚本）等 |

> `docs/`（含 dev-history）只在本 fork `main` 维护，不随 PR 发给上游。从方案、开发、推 `main` 到过滤生成 `upstream-pr` 与提 PR 的完整步骤见[开发与上游同步流程](dev-workflow.md)。

## 一之一、上游协作与交付偏好（2026-11-30）

本节约束的是本项目继续向上游交付的工作，不声称已经获得上游对每一条细则的书面确认。上游关于 Docker 的口头意见只支持“不把本 fork 的工具链强加给上游”，不能扩大成拒绝一切额外功能；以后有新意见，先确认具体范围再更新这里。

1. **只交付 Web 运行所需改变**。不把 Android / Capacitor、Gradle / SDK、APK 构建模板或签名发布包装进上游 PR。不为了“顺便支持原生”再引入一种框架。PWA、浏览器分享、离线缓存属于 Web 能力，各自仍有独立验证边界。
2. **Docker 只留 fork，不上游提交**。生产与开发容器都在 fork 使用，不要求上游维护者或用户安装 Docker。`Dockerfile*`、compose、`.dockerignore`、`.devcontainer` 以及私有端口、路径和个人数据不进入上游交付集。通用 Web 逻辑不能借故被误删；Linux 静态 Web 服务不自动等于必须提供容器。
3. **减小审查范围，而不是堆叠无关工作**。一次只解决一个实际问题，优先已有框架/组件；不夹带整体重构、无关样式翻新、泛化性能优化、额外依赖与工具升级。未有批准不扩大枚举、搜索预算或并发求解。界面与计算模块完成后统一验证，用模块级说明替代持续报告细节。
4. **把兼容和验证分开讲清**。旧链接/分享格式兼容、八语言、常规 Web 构建和与本次问题相关的回归分别说明。新共享字段优先可选追加；无法证明真实游戏有效时不得写成游戏已验收，瞬时高功率不能冒充整周期持续供给。
5. **让上游复审更省力**。提交前描述用户问题、实际解决方式、受影响文件、检查结果及已知限制，减少长段自动日志和与本 PR 无关的截图、调试道具或 fork 内部任务链接。不要把测试通过冒充模型全局最优，也不要把口头建议扩展成额外大改。
6. **分支和推送都需要边界**。fork 私有文档、Docker 与开发环境留在 fork；上游分支按[同步流程](dev-workflow.md)从批准的 `main` 代码和明确排除项生成，不把 PR 生成后再混入这些文件。推送前必须明确目标、展示最终差异并取得用户授权；已经打开的 PR 后续更新不算默认许可。

**本地待整理状态**：近期的纯 Web 整理在独立 worktree 和独立分支提交，未推送。`upstream-pr` 永久性合规结果仍应由 `main` 机械生成，不能把一次临时整理变成长期手工维护 PR 的惯例。`main` 本地与远程存在历史分歧，不在记录偏好时顺便 rebase、强推或改写历史。

这些原则已经落实到[开发与上游同步流程](dev-workflow.md)的过滤清单、包依赖审查、PR 描述及异常处理中。后续接手不能只用“已经过滤 `docs/`”作为全部合规证明。


## 二、v1.12.0 落地内容

| 分类 | 内容 |
| --- | --- |
| 燃料 | 新增 `wulingHigh`（高容武陵电池，6400W / 40s），只能追加在 `FUELS` 末尾；UI 顺序走 `FUEL_DISPLAY_ORDER` |
| 区域规则 | `WULING_BATTERY_FUELS` 增加 `wulingHigh`（谷地不可限速 + 跨区提示） |
| 电网码 | `FUEL_TO_CODE` 增加 `wulingHigh: "WH"` |
| 图标 | `public/fuels/wulingHigh.webp`（由社区提供的 256×256 官方素材缩到 64×64） |
| 移除 | 早期研究用的「分流工作台」（`components/splitter/`、`utils/splitter/`、`Sidebar/` 入口、54 个 `splitter*` i18n key） |
| 站点配置 | GitHub / Issues / 群 / 教程 / 域名集中到 `src/config/site.ts`；README 重写为功能说明；新增 `docs/architecture.md` |
| 站点 | `CANONICAL_WEB_ORIGIN`、`index.html`（canonical/og/hreflang/JSON-LD）、蓝图导出默认网址统一为 `https://dige-2st.pages.dev` |
| 版本 | `factory-designer@1.11.1` → `dige@1.12.0`；changelog 新增 `v1.12.0` 小节（8 语言） |
| 工程 | Biome 配置对齐既有风格 + 修复 lint；新增 CI 工作流（typecheck / lint / 自测 / build） |
| 功率口径 | `MAX_TARGET_POWER` 32767 → **65535**；分享码历史 15 bit 槽保留，超出部分写尾部 `targetPowerWide`（16 bit，可选，老码字节不变） |
| 震荡池基建 | 新增 `src/utils/oscBudget.ts`：设备容量（3/5/1/1，限速器 1，默认整方案 48）、设备上限→最大分母、传送带每 30 分钟吞 1 个的损耗边界、单支区间（口径 B）、瓦数↔投料速率、档位吸附；配套 `scripts/selftest-osc-budget.mjs` |

## 三、设计取舍：九宫格从 4×5 收敛到 3×3

最初的方案是 **4×5** 电网数独，迭代后产品与代码均为 **3×3 九宫格**：

| 维度 | 早期方案 (4×5) | 现行实现 (3×3) |
| --- | --- | --- |
| Y 轴 | 1~4 取货口 | **1~3 路**（`branchCount=0` 映射 row0；`>3` 不入盘） |
| X 轴 | ≤20 / 20–100 / 100–300 / 300–800 / >800 | **≤100 / 100–500 / >500** |
| 废解 | (Y=4, X=5) | **(row=2, col=2) = 3 路 × 千瓦** |
| 搜索窗 | `maxWaste=1000`（或 1200） | 求解器内部 `SEARCH_MAX_WASTE = 1200` |
| 电池底线 | 5% | `MIN_BATTERY_CUTOFF = 5` |
| 内部枚举 | 1~4 路 | 仍 `PARAM_LIMITS.MAX_BRANCHES = 4` |
| 移动端 | Bottom Sheet | 居中 `DecisionMatrixModal` |
| 侧栏 | 去掉三大约束 | `ConstraintsField.tsx` 已删；高级区只留相位差 |

分享码仍锁历史槽位：`maxWaste=1000`、`minBatteryPercent=5`、`maxBranches=4`。求解器使用内部 5% 电量底线与 4 路枚举；`maxWaste` 默认以 1200 为基准，**有限且大于 1200 的外部值会实际生效**，见[池预检调整链语义](pool-adjust-chain.md)。

## 四、核心数据流

```text
Sidebar 精简参数
  → App.runCalculation → factoryDesigner.worker
    → solveWithPoolAdjustChain（初次 + 预检剔光后的有限重试）
      → FactoryDesigner.solveCandidates()
         Track A: autoPlanBasePools=true
         Track B: autoPlanBasePools=false
         merge by _buildOutputSignature
      → filterByPoolBattery（完整候选）
      → buildSudokuDecisionMatrix()
    → { solutions, matrix, defaultSelection }
  → SolutionList
       PC: 左 3×3 + 右 Dashboard；滚过 sentinel 后 38px StickyHud + Popover
       Mobile: 常驻 sticky HUD（67d44b6）+ 可拖动无遮罩非模态决策盘（200084f；清晰化 46e3399）
```

## 五、关键接口

### 求解器宽窗 + 双轨

`src/utils/FactoryDesigner.ts`

- 电量底线固定 `MIN_BATTERY_CUTOFF(5)`，内部枚举 4 路。`maxWaste` 默认 = 1200，只接受有限且 >1200 的显式外部值；不是继续忽略更大的冗余上限参数。
- `solveCandidates()`：先 `autoPlanBasePools=true` 再 `false`，合并签名去重；`solve()` 再建盘，不自行跑 worker 的预检调整链。
- `solveWithPoolAdjustChain`：仅预检剔光时按固定 `[2000,3000]` → 降投料 → 升投料重试；首个有解即停。投料不再截到 1.5/分，在当前满速带附近有限调整，计划至多 17 步（另加 initial）。详见[专章](pool-adjust-chain.md)。
- `_getDirectBaseConfigs`：覆盖硬顶（covering hard-top）即使浪费 > 1200 也发出，供右上角纯常驻格。
- `calculateBasePower()`：核心 200W + 手动常驻行 + 自动补齐（`floor(剩余/主燃料功率)`）。

### 分桶

`src/utils/decisionMatrix.ts`：浪费 5W 容差 → 分流器数 → 分支数 → 副燃料震荡速率 → 方差；右上 (0,2) 纯常驻特权格；右下 (2,2) 永不填。

### 无解诊断

`src/utils/failureDiagnose.ts`：`diagnoseNoSolution(params, t, precheck, adjustmentError?)` 仍返回原来的 `primaryHint / secondaryHints`，另加可选 `inferredCause`，只根据参数与预检报告推断用户可能做过的操作（零头投料、池供电超过目标、关闭自动常驻、燃料与分支上限、电量不足、综合约束）。`ErrorState` 先显示推断，再显示原主提示；`poolAdjust.error` 另行展示为可选中复制的等宽原文。本字段不改变 fail-open 或 `unsimulated` 删除逻辑，`requiredWaste=0` 的第 7 项仍待议。

### 分享码

`src/utils/shareParams.ts`

- 旧槽仍恢复 `minBatteryPercent=5` / `maxBranches=4` / `maxWaste=1000`；只有尾部 `maxWasteWide > 1200` 时，才覆盖冗余上限为较大的值，不能把后者概括成“固定限制为 1000”。
- `_wideConfig` 按 optional 标记触发额外精度数据：Float64 two-word 池投料、53 位池设备字段和手动常驻行计数。旧字段格式不可改，扩展只在末尾追加；**poolRate 本身的分享精度保留，并不等于求解精度已解除整数十分位约束**。
- 常规目标功率保留旧 15 bit 兼容槽，超出才走 `targetPowerWide`；`maxWasteWide` 是独立的 16 bit 尾部字段，不要混为一项。transport scope 与求解设备/投料归一化各自独立。
- 燃料用**数组下标**编码：新燃料只能追加到 `FUELS` 末尾，`selftest-grid-code.mjs` 有硬断言。

### 常驻层

- `manualBaseLines`（`{ id, fuelId, count }`）由侧栏 `BasePowerBuilder` 编辑；分享尾部 `_hasBase + baseN Fuel/Count` 已覆盖，老码缺失时走默认；profile 参数透传保存。
- `autoPlanBasePools`：`true` 自动补齐、`false` 不补、`undefined` 走旧 floor 语义。

### 主题

`src/utils/useTheme.ts`：`dige_theme`，未手动覆盖时 6:00–18:00 light，否则 dark；切主题必须让 Chart.js 重绘。

## 六、测试与检查

下面是长期保留的代表命令，不把示例文件数写成完整 CI 文件数。当前准确清单以[CI workflow](../.github/workflows/ci.yml)为准：注册 **18 个 `.test.ts` 文件**；当前功能基线的实测总数见本文件前部。早期档案的 44/44、82/82、102/102 对应各自阶段，不直接复用为当前通过数。

```bash
pnpm run i18n translate                             # 8 语言同步（346 keys）
pnpm run typecheck                                  # 两套 tsconfig 均 0 错
pnpm run lint                                       # Biome 0 错
pnpm exec tsx scripts/selftest-matrix-7665.mjs      # 7665W 九宫格回归
pnpm exec tsx scripts/selftest-gate-burst.mjs       # 准入口格位 + 池脉冲正反场景
pnpm exec tsx scripts/selftest-pool-adjust-chain.mjs # 调整链、真实窗口与投料边界
pnpm exec tsx --test src/components/ui/useDraggablePanel.test.ts src/utils/failureDiagnose.test.ts src/utils/candidateSignature.test.ts src/utils/chartWindow.test.ts src/utils/progressiveSearchBudget.test.ts src/utils/poolFeedSplit.test.ts src/utils/poolAdjustChain.test.ts src/utils/poolChartSegments.test.ts src/utils/poolPulseRegression.test.ts src/utils/poolOverSupplyRegression.test.ts
pnpm build                                          # 产物 dist/
```

期望（武陵 + 中容武陵，7665W）：默认格约 **7666.7W / +1.7W / 1 路**；右上 (0,2) **9800W / +2135W / 0 路**；右下 (2,2) 空。

## 七、自测脚本与不入库项

自测统一放在 `scripts/selftest-*.mjs`（v1.12.0 起废掉 `_` 前缀约定）。**现有 12 个自测均入库并由 CI 执行**；新增自测不能只落文件不接 CI：

| 脚本 | 覆盖 |
| --- | --- |
| `selftest-grid-code.mjs` | 电网码往返 + 燃料编码下标锚定 |
| `selftest-region-limiter.mjs` | 地区 × 燃料限速矩阵 |
| `selftest-i18n-grid-keys.mjs` | 电网码/公告 i18n key 完整性 |
| `selftest-matrix-7665.mjs` | 7665W 九宫格回归（默认格 / 右上硬顶 / 右下废解） |
| `selftest-osc-budget.mjs` / `selftest-osc-scenarios.mjs` | 设备预算、档位吸附与震荡池场景 |
| `selftest-stage-matrix.mjs` | 9 组阶段场景 + 独立电池仿真 |
| `selftest-gate-burst.mjs` | 准入口成串放行、池脉冲正反场景 |
| `selftest-power-integration.mjs` | 秒级燃烧段与功率积分 |
| `selftest-pool-precheck.mjs` | 池预检、富余阈值与诊断 |
| `selftest-solve-timeout.mjs` | worker 超时、取消与 App 接线 |
| `selftest-pool-adjust-chain.mjs` | 固定冗余档、升降档、真实窗口与投料边界 |

`src/components/ui/useDraggablePanel.test.ts` 与 `src/utils/` 的 `failureDiagnose` / `candidateSignature` / `chartWindow` / `progressiveSearchBudget` / `poolFeedSplit` / `poolAdjustChain` / `poolChartSegments` / `poolPulseRegression` / `poolOverSupplyRegression` 共十个 `.test.ts` 已用 `tsx --test` 接入 CI。2026-11-29 原拟合回退后为 75 条；v1.12.1.2 阶段一增加共享预算与签名测试后，实测合计 **82/82**。取点拟合专用的 `chartOverview` 源文件与测试已随用户放弃该项而撤销。

| 路径 | 说明 |
| --- | --- |
| `android/` 工程 | 可不提交；CI 在无目录时 `cap add android` |

## 八、已知坑

1. **`SEARCH_MAX_WASTE`（1200）≠ 分享锁值 `maxWaste`（1000）**。默认基准在 `src/types/matrix.ts`；显式放宽由 FactoryDesigner 采用，固定重试档在 `poolAdjustChain.ts`。不要把三者混成分享协议变更。
2. **`solve()` 返回 `SudokuDecisionMatrix`**，不是数组；旁路脚本必须读 `.solutions` / `.matrix`。
3. 双轨是串行两次 `runOscillationPipelines()`；不要在 4 路全枚举上再叠无剪枝搜索（OOM）。
4. 矩阵格与 `solutions[]` 靠**对象引用**对应；Worker 结构化克隆后不能再次深拷贝。
5. 蓝图导出打印分享锁值，真实浪费看 `solution.waste`。
6. `html.light` / Chart：切主题必须走 `useTheme` 总线并强制 `update`。
7. 高功率燃料（高容武陵 6400W）在「目标落在两台之间」时只能出硬顶解（例：7300W → 2×6400+200 = 13000W），属物理限制，不是 bug。
8. Biome：仓库历史代码是双引号 + 80 列，配置已按此对齐；不要单方面改成单引号，否则全仓 diff 爆炸。
9. 新脚本要接 CI、开发文档要记日期与四位版本；待议文件不是开工批准。详见[版本规则](dev-history/VERSIONING.md)和[边界待议](dev-history/2026-11-27_池预检调整链边界_待议.md)。
10. **无头浏览器配置不要放进项目根目录**：Docker 开发 Vite 以 300ms 轮询项目目录，本次临时浏览器 profile 在项目内引发持续变化并阻塞 Vite，主机与容器内部 HTTP 都超时；关闭测试浏览器并将 profile 移到项目外后即恢复，无需重启容器。调试脚本、缓存、图片也不能因“临时”而混入被扫描的产品目录，正式文档只保留明确对应已验证现状的有效证据。

## 九、需求排序与后续计划

以下是 2026-11-27 定下的需求顺序，以及 2026-11-28 用户逐条答复后的处理。排序保留原编号，便于换话题后追溯；「另出方案 / 待议」均不是编码授权。当前 v1.12.0.2 任务书见[修复小包方案](dev-history/2026-11-28_v1.12.0.2修复小包方案.md)，更早记录见[合订日志](dev-history/2026-11-26_二开早期开发日志合订.md)。

| 原顺序 | 需求 | 难度 / 体验收益 | 当前处理与决策追溯 |
| --- | --- | --- | --- |
| 1 | 错误页显示 `summary.error` | 低 / 中高 | **已完成本地验收 `d931a75`**：先推断用户可能做过什么，再显示主提示；trace 下附可复制的 `poolAdjust.error`，8 组诊断测试入 CI。方案第一节 |
| 2 | 原设想：投料限到 1.5/分或提示截断 | 低 / 中 | **已完成本地验收 `8ef5072`**：不加输入上限；多条满速常驻 + 零头震荡 + UI 拆分与设备预算提示；调整链不拆已有常驻带。方案第二节 |
| 3 | 超时提示修正 | 低至中 / 中 | **本轮不做**：玩家瓦数需求集中在四号谷地 4–6k、武陵 5–9k，分布集中，很快有解，超时基本不出现 |
| 4 | 周期图表拨档开关 | 中 / 高 | **当前功能轮 v1.12.1.1，撤销拟合、保留基础周期 / 时间窗口**：按用户明确要求放弃取点拟合。整周期均值实现已用 `d03f46c` 回退，原概览选点 `638d5eb` 已用 `8f4f5da` 完整撤销，未提交的区间均值试验同时丢弃；原有的周期/时间两档、缩放、拖动、双指和精确值保留。回退后同一 2h 示例有 67 个电量 100% 点，精确值 104 个；不把这一实例扩成全部工况已验收，未发布 |
| 5 | 决策盘「重置位置」入口 | 低 / 低 | **真机通过**：黄按钮右、白字左的绿色「决策盘居中」和移动端图标工作正常。提交 `f1dfea4` |
| 6 | 移动端决策盘悬浮化 | 中 / 低至中 | **小窗真机验收通过**：HUD 置顶 `67d44b6`；拖动、窗外滑动与空白不关闭 `200084f`；取消毛玻璃 `46e3399`，用户确认全部小窗预期已达到。HUD 状态第二行修补 `1ddfd1e` 也已通过观感确认 |
| 7 | `unsimulated` 导致 `requiredWaste=0` 却报「富余不足」 | 中 / 中 | **等待可复现素材**：已确认评估方向。只有证实全部由 `unsimulated` 删除，才按文档 A 调整文案；没有证实前保持现状，不大胆放宽剔除规则 |
| 8 | 多池预检的保守近似（可能误删相位错开的可行解） | 高 / 中 | **暂缓立项**：需游戏内或独立仿真的相位对照，不能用相同口径自测互相证明。见[边界待议](dev-history/2026-11-27_池预检调整链边界_待议.md) |
| 9 | 多池联合调参 | 高 / 中 | **用户已批准开工：v1.12.1.2，阶段一已通过本地验证（`73da5af`），进入增量矩阵验证**：共享 8 秒、总量最多 18 次（含原链），首解先行、有限补充候选；禁止多 worker 与笛卡尔积。先验证预算、候选签名和增量引用，再接 worker / App。不能把阶段立项当作完整功能验收，不推送或发布，见[正式任务书](dev-history/2026-11-29_v1.12.1.2_有界渐进式出解方案.md) |
| 10 | 上游 #2 编码器 + 分流链 | 很高 / 低 | **搁置**：2026-11-29 上游仍为 OPEN，存在降级计算风险；保持记录在案、暂不实现 |
| 11（补充核验） | 高级时序参数与分支相位差是否实际使用 | 只读调查 | **已完成**：相位差在用且一直生效；完整链路与两个附带边界见方案第六节 |
| — | 图表黄色池曲线和游戏对照 | 无需开发 | 仍缺人工游戏截图对照，可与第 4 项验收一起做；程序自测不能冒称完整游戏验收 |

当前实施顺序：**5 → 12 → 6 → 13 → 2 → 1**，按开发难度与意见清晰度排序（编号 12、13 为手机实测新增项）；第 7 项另行拍板，第 4 项在修复轮后单独开功能方案。上游 issue #13、#14、#16 已由自定义池覆盖，#2 为 OPEN 但在本项目暂缓，见第十二节。

## 十、相关文档

- [`README.md`](../README.md) — 功能概览、与上游差异、快速开始
- [`docs/architecture.md`](architecture.md) — 模块与求解链路
- [`docs/grid-code.md`](grid-code.md) — DIGE 电网码 B
- [`docs/docker.md`](docker.md) — Linux Web 构建与 Docker 开发
- [`docs/pool-adjust-chain.md`](pool-adjust-chain.md) — 固定冗余档、升降档、预检与 UI 语义
- [`docs/dev-workflow.md`](dev-workflow.md) — fork `main` 开发 → 过滤 `docs/` 生成 `upstream-pr` → 上游 PR 的流程
- [`dev-history/VERSIONING.md`](dev-history/VERSIONING.md) — 开发文档日期、四位版本及升级规则
- [`dev-history/README.md`](dev-history/README.md) — 任务书、验收报告、待议清单的日期版本索引

## 十一、自定义震荡热能池（v1.12.0 新增）

- 侧栏 `OscillationPoolField` 管理 `params.oscPools[]`（`fuelId` / `enabled` / `deviceLimit` / `maxPerMin`）。
- 求解器构造时把每个池拆成「满速带 + 余量震荡」：`oscBudget.poolPowerForRate()`。满速带每满 1.5 个/分（源矿 7.5）一台，结构为取货口 + 3 分器串联 + 热能池，**不放存货口**；余量按 `2^a·3^b` 吸附成一条震荡支路。
- 池功率从原始目标里扣除；每个池先判断满速带与零头余量，只有余量大于 0 才继续寻找分支，最后复核单池设备费用。不能仍用 `48 − 池设备占用` 直接约束所有系统分支；跨分支总量的游戏含义尚未确认。
- 结果后处理：把池功率加回 `avgPower`/`powerLog`；纯常驻 + 池方案会按各池周期 LCM（封顶 600s）合成 `powerLog`/`batteryLog`，`poolPowerLog` 与 `powerLog` 同长同索引，图表按同一套重采样绘制。
- 燃料 BOM 计入池消耗（`poolBandCount` / `poolOscRatePerMin`），「每天节省」按满带满载 + 余量震荡折算，池只贡献消耗不吞掉节省。
- 分享码尾部可选组：`_hasPools` + 4×(燃料 5 / 投料量 10 / 设备 7 / 启用 2)，以及 `_hasBase` + 4×(燃料 5 / 台数 4)。
- **多位投料（v1.12.0.2，`8ef5072`）**：不再截到一台满速，每满 1.5/分（源矿 7.5）就是一条常驻；零头照常震荡。`solution.poolFeedSplit[]` 统一记录拆分与设备占用，UI 有拆分 / 超预算提示。调整链保留当前常驻带，原本全零头时才允许降到 0，计划仍最多 17 步（另加 initial）。投料超过目标功率是新的正常诊断场景，旧“8/分固定若干解”不得当基准。

## 十二、上游 issue 处理情况

本项目用**功能覆盖**而不是逐条回复的方式处理上游 issue：

| 上游 issue | 诉求 | 当前实现 |
| --- | --- | --- |
| [#16](https://github.com/djkcyl/D.I.G.E./issues/16) 希望增加一个主燃料多选功能 | 想让常驻/震荡同时吃多种电池 | **已由「自定义常驻热能池」实现**：多行、每行独立选电池与台数，配合「自定义震荡热能池」可再指定一种电池做震荡 |
| [#13](https://github.com/djkcyl/D.I.G.E./issues/13) max Fuel/hr 与第三燃料 | 想限制每小时耗料、并加第三种燃料 | **已由「自定义常驻 + 自定义震荡热能池」实现**：主/副/自定义常驻/自定义震荡可同时存在，投料量按个/分钟直接设定 |
| [#14](https://github.com/djkcyl/D.I.G.E./issues/14) 常驻燃料上限 | 想把基础供电限制成指定的燃料与台数 | **已由「自定义常驻热能池」实现**：每行独立指定燃料与台数，例如「基础只放 1× 高容谷地」直接照排即可 |
| [#2](https://github.com/djkcyl/D.I.G.E./issues/2) 回灌分流 / 能量泄漏 | 用 loopback 实现任意 1/x 精度 | **上游 OPEN，暂缓实现**：2026-11-29 再次核验；不是已关闭或已完成。调研与取舍记录在 [`docs/upstream-issue-2-loopback.md`](upstream-issue-2-loopback.md) |
| [#9](https://github.com/djkcyl/D.I.G.E./issues/9) 赞助渠道 | 想赞助项目 | 不属于代码范畴，未处理 |

## 十三、当前轮次与跨话题交接快照（2026-11-28；最新修订至 2026-11-29）

1. **接手入口**：当前分支 `main`，代码基线 `f423084`。已验收任务书为 [v1.12.0.2 修复小包方案](dev-history/2026-11-28_v1.12.0.2修复小包方案.md)，当前发布办理入口为 [v1.12.1.0 发布与上游同步方案](dev-history/2026-11-29_v1.12.1.0_发布与上游同步方案.md)。需求历史见第九节。接手时仍须重新查询 `git status` 和分支推送状态，不能把本页快照当成实时线上状态。
2. **第 5 项已提交且真机通过**：`SolutionList.tsx` 的绿色「决策盘居中」按钮与移动端居中图标已被用户实际操作确认正常。提交 `f1dfea4`，8 个 locale JSON 使用 `hudRecenterPicker`，i18n / Biome / typecheck / build 通过。
3. **第 6 项已提交、环境已验证**：运行中容器已是 `0.0.0.0:3001 → 5173`，无需重复重建。`vite.config.ts` 原先把 HMR 写死 `localhost:3000`，手机会连自己；已改为沿用页面 hostname + `clientPort=3001`。HTTP 200、实际客户端参数和 WebSocket 均已验证，提交 `89724b2`。上游同步默认排除该提交（含根目录 README 变化），不能照旧无条件带入。
4. **第 12 项已完成并真机通过**：`67d44b6` 解决移动 HUD 不跟随置顶。三按钮挤压状态数字的问题由 `1ddfd1e` 使用移动端 `flex-wrap` + 状态 `order-last w-full` 改为同栏第二行完整展示，桌面保持 38px 单行；lint / typecheck / 67 条单测 / build 通过，用户确认观感可接受。
5. **第 13 项已通过全部小窗预期**：`200084f` 的共用拖动、sticky HUD、周围页面滚动 / 折叠收放、空白不关闭与居中均经用户真机认可。原毛玻璃遮罩已按反馈整层删除，面板改回实体底色，提交 `46e3399`；源码不再含遮罩、body overflow 锁或 `aria-modal`，lint / typecheck、全部 67 条单测及构建通过。用户随后明确确认“手机上对小窗的预期都达到了”。HUD 状态文字第二行另记第 4 条，不影响本项结论。
6. **长期约定**：i18n 同义 key 取信息更完整、更易懂的名称，本次保留 `hudRecenterPicker`；每完成一个模块就同步本文与相关现行专章。规范已写入[项目 CLAUDE.md](../CLAUDE.md)和[开发流程](dev-workflow.md)，后续模型不得依赖聊天记忆判脏或判验收。
7. **第 2 项已完成本地验收**：提交 `8ef5072`，支持多条满速常驻 + 零头震荡，调整链只在当前满速带附近有限尝试，方案统一挂 `poolFeedSplit`。59 条单测、12 个 CI 自测、i18n 318 keys、全仓 lint、typecheck、build 全过。多组真人输入已确认拆分提示正常；高投料超过目标功率时按实际供给诊断，不沿用旧截断后解数。后续 9 个诊断 key 加入后总语言键数为 327。
8. **第 1 项已完成本地验收**：提交 `d931a75`。`DiagnosisResult.inferredCause` 由已有参数 / 预检推断，用户先看可能原因再看主提示，随后可复制 `poolAdjust.error` 原文。8 个原文 / 标题 key 已补齐 8 语言（总 327 keys）；`failureDiagnose.test.ts` 8 组入 CI，全部 67 条单测通过。第 7 项保持未拍板，`requiredWaste=0` 不冒认零头原因。
9. **本轮已验收（本地）**：六项代码已按「5 → 12 → 6 → 13 → 2 → 1」全提交。`46e3399` 去掉毛玻璃后，用户确认手机小窗全部预期实现；`1ddfd1e` 将状态文字改到第二行后，用户又确认观感可接受。自动测试 / lint / typecheck / 67 条单测 / build 全过。上游发布尚未做，仍只 commit、未 push、未动 PR。后续明确待办为第 4 项图表拨档（另开功能方案及 4 待决问题）、第 7 项选择 A/B/C、第 8 项多池相位实测、第 9 项联合调参细化；图表黄色池曲线还缺游戏内人工对照。第 3 项不做，第 10 项搁置，不是欠开发项。
10. **取点拟合已被用户明确要求放弃并回退（2026-11-29）**：`d03f46c` 撤销全域均值，`8f4f5da` 撤销原有概览取点；未提交的区间均值及临时调试属性也全部丢弃。基础的周期 / 时间窗口、缩放、拖动、双指与精确值交互保留。实际浏览器数据中，2h 的时间档为 901 点，67 个电量点达到 100%；精确值为 601 点，104 个达到 100%。完整 **12 个自测脚本 + 75/75 单测 + 8 语言同步 + typecheck + lint + build** 通过。以上均为本地回退与自动验证，未更新应用 v1.12.1.0，也未推送或发布；不得继续按照已删除的均值待议开工。

## 默认保留池意图与锁定投料：2026-11-30 返修待统一测试

这是一个 Web 功能调整，不需要重新引入 Android 开发。上一独立时间选择模块已提交为 `109db1f`；本返修及此前试验的池偏好代码仍为工作树修改，未未经统一验证就提交、推送或发布。应用版本保持 `1.12.1.0`。

### 本次已经写入的行为（不是已通过验收的声明）

- 默认保留已启用且有效配置的用户自定义池，在已有真实合法候选中优先保留全部意图。原来的“优先使用”开关不再承担此职责，其他候选不删除，用户手动选格仍保留原优先权。
- 新开关明确改成“锁定投料”。开启后，原始首轮与有限扩展都保持该池原十分位投料，不允许把改档、停池后的输出伪称锁定成功；未锁定时仍沿用既有有限调整。找到其它实际解不代表满足了锁定条件。
- 状态和竖线按真实结果着色：不增投为绿、增加投料为黄、未保留指定池为红。继续显示原输入、实际投料、额定和真实池均值、溢电与低谷；均值不能替代完整覆盖，6400W 只是额定峰值而非恒定连续供给。
- 分享协议保留旧的试验偏好位兼容，另在全部既有布局后追加每池独立可选锁定位；旧偏好不自动升级成锁定，缺失锁定位不引入硬约束。多池分别判断，不同时满足全部启用有效池时不能把任一匹配冒充符合整体意图。
- 保持现有 FactoryDesigner 物理模型、矩阵、消息、手动选格与共享 8 秒/最多 18 次尝试边界；没有额外 worker 池、预算或搜索维度。

### 实际开发与验证边界

- “锁定投料”已按项目 CLI 从 UTF-8 模板同步八种语言，工具输出 8×346 keys 同步。语言写入属于开发，不等同类型检查、回归或实际前端验收。无头控制台的空返回没有被冒充成文件写入证明，最终从文件和 CLI 输出核实。
- 对应回归文件已更新到新的默认意图、颜色比较、锁定边界、多池与分享兼容；**尚未运行更新后的完整回归、类型检查、lint、构建或实际浏览器/手机验证**，不能用旧通过数冒充本返修验收。
- 当前停止这部分开发，等待用户决定是否统一安排测试。后续要先测试完整状态是否符合用户体验，再决定新的局部调整；不沿新近实现自动扩展其它功能或模型。
- 2026-11-30 后续命名确认：界面按钮已改为 **“锁定投料上限”**，同一 i18n key 经项目 CLI 模板同步全部八语言，仍 346 keys。仅更改界面文案，未将既有的严格匹配具体档位改成单纯的允许低于上限的算法；若需要后者，必须另行讨论后开发。
- 任务与现行接口说明：[返修任务书](dev-history/2026-11-30_v1.12.1.3_保留池意图与锁定投料返修.md)、[架构](architecture.md)、[池调整链](pool-adjust-chain.md)。旧的偏好试验截图与旧验证脚本不能当新功能验收证据。

### 本次检查已闭环，真人观察与自动证据分开

用户手动反馈：开关开启时，解都优先参与指定池，投料量不高于其输入，符合预期。该结论属于用户当前场景的实际观察，不扩大成任意配置下必有解或全局最优，也不能代替后续真实曲线和更多参数核对。

2026-11-30 在用户对代码检查授权后，本返回的相关回归 **44/44（8 suites）** 通过，两个池调整/预检脚本通过；TypeScript、lint、八语言同步和生产构建均通过。首次 lint 仅有本次偏好实现与测试的格式/import 排序问题，安全整理后全仓 177 files 通过。生产 PWA 预缓存 **28 entries / 1557.90 KiB**。原始执行日志：`D:\SoftwareDevelopCase\.tmp-recovery\upstream-review\lock-feed-validation.log`。

本次仅对关联模块闭环，不表示所有历史回归、所有输入组合和游戏真机均已重新验收。当前前端与锁定功能已在 `b30cea9` 本地提交，未推送、未公开发布；后续进一步开发由用户另行决定。Android 原生工程不属于本返修。

## 纯 Web 构建入口与 Docker 分支边界（2026-11-30）

### Android 构建已退出当前工作树

原先并没有完整 Android 工程或 APK 产物，但仍有 Capacitor 配置、三项依赖、三个命令与未启用的 APK CI 模板。现已从 fork 工作树删除这些入口、更新声明与锁文件，并将旧 Docker/APK 指南改为 Linux Web 部署文档。没有启用 Android SDK 或重新创建原生工程。

保留 PWA、网页分享和安全区布局。旧分享协议的 URL 回填只是网页兼容，不是 Android 打包入口或运行时依赖；没有因此添加 Capacitor 代码。

### fork 与 upstream-pr 的 Docker 边界

- 当前 fork 的 `Dockerfile`、`Dockerfile.dev`、两个 compose 与 `.devcontainer` 配置原样保留，已实际用 Git 对比确认无修改，继续用于个人 Docker 开发和 Linux Web 部署。
- 本地 `upstream-pr` 在 `D:\SoftwareDevelopCase\.tmp-recovery\upstream-pr-web-only` 检查与整理，没有切换主分支或打扰现有开发源码。其 Docker/容器 IDE 入口与 Android 入口一并移除；相对已核对上游 `21c2a0a` 的这些构建文件差异为空。
- 通用 Web/Nginx 配置与正常 Web 功能不混作容器专用文件或原生打包代码；不把 fork 文档或后期新功能导入 PR 分支。
- 两个工作树的 TypeScript、lint 与生产 Web 构建全部通过，依赖与锁文件已同步。旧 Web 依赖缺离线元数据时已使用官方 registry 补齐，当前 fork 的 frozen-lockfile 离线安装核验也通过。

没有为此次清理额外启停 Docker 容器，不能仅凭网页构建声称重新验证了容器服务。fork 的 `5c4d6af` 与本地 `upstream-pr` 的 `7742382`，分别本地提交，未推送到远程 fork 或原上游；远程 fork/upstream-pr 仍为 `7fcfffc`，未被推送。相关清理说明见[任务书](dev-history/2026-11-30_Web部署_Android清理与Docker分支边界.md)，## 手机人工验收与中级待议：警告应靠近正在比较的方案

用户已手动确认手机关键交互及本轮池偏好/锁定投料体验符合预期。此处认可的是实际界面和功能场景，不等同于任意游戏参数、电源建模或完整周期曲线都已验收。

用户另外指出：决策盘在右侧比较/选方案时，红绿灯和投料表现仍在左侧配置栏，需要回头点开左栏才能确认该方案是否符合意图，分离感较强。**此项记为中级、待议**：只研究摘要应如何靠近当前决策（如决策盘附近或所选方案的短提示），保持左侧详细信息和同一数据口径，避免两处信号/候选不同。在方案与位置拍板之前不调整布局，也不另起一套计算。详见[红绿灯警告位置待议](dev-history/2026-11-30_红绿灯警告位置_待议.md)。

执行日志保存在 `D:\SoftwareDevelopCase\.tmp-recovery\upstream-review\docker-android-cleanup-validation.log`。
