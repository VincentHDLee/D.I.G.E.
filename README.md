# D.I.G.E.

D.I.G.E.（Dijiang Integrated Generator Efficiency）是《明日方舟：终末地》热能池发电方案计算器：给定目标功率，在既定模型、约束与有限预算下搜索「几台满速 + 几路震荡分流 + 取货口/分流器怎么配」的方案，并逐秒仿真校验电池不被抽干。有限尝试与设备/模型规则共同决定结果边界，不承诺所有目标的全局最优解。

公开应用版本与内部开发轮次分开：对外展示采用三位标记，内部开发任务可以保留四位编号。不要把内部轮次直接当作公开发布版本，应用公开版本以 `package.json` 的 `version` 为统一来源。

upstream 发布中可确认的修复、与我方实现的差异，以及本地工作分支的验收状态，统一见[维护与上游交接](docs/handover.md)。渐进式出解只是本地后续模块之一。

- 在线地址：https://dige-2st.pages.dev（本项目部署，`src/config/site.ts` 的 `canonicalOrigin`）
- 上游原站：https://dige.aunly.cn（上游 djkcyl/D.I.G.E.，口径可能与本项目不同）

## 视频教程（有版本差）

入门可先看 B 站教程：https://www.bilibili.com/video/BV1mjZwBaEXi

**注意：视频录制于 v1.10 时期，没有演示后续新增的功能**——宽窗自动求解（不用再手调浪费/蓄电底线）、3×3 电网九宫格、电网码与多存档、双主题、地区规则、自定义热能池，以及游戏 1.7 的高容武陵电池。按视频逐步操作时遇到界面差异属正常现象，以本 README 与界面文案为准。

## 燃料数据（游戏 1.7）

| 燃料 | 功率 | 燃烧时长 | 备注 |
| --- | --- | --- | --- |
| 源矿 | 50W | 8s | 通用 |
| 低容 / 中容 / 高容谷地电池 | 220W / 420W / 1100W | 40s | 四号谷地 |
| 低容 / 中容 / **高容**武陵电池 | 1600W / 3200W / **6400W** | 40s | 武陵；谷地内不可用准入口限速 |
| 自定义燃料 | 自填 | 自填 | 主/副燃料均可覆盖 |

一条满速传送带 0.5 个/s、燃烧 40s 的电池对应 20 台热能池满载，所以高功率燃料的分流档位会很粗——这是燃料粒度决定的，不是算法缺陷。

## 游戏特性

- **物品准入口限流是成串放行，不是均匀拉长间隔**：设到 `6n` 个/分钟时，以 5 个传送带格位（10s）为周期，**连续放行 n 个、再空 5−n 个**（6/分 = `■□□□□`，12/分 = `■■□□□`，以此类推）。平均速率仍是 6n/分，但下游热能池会看到「成串 + 长空档」，仿真必须按格位序列推演。详见 [architecture.md](https://github.com/VincentHDLee/D.I.G.E./blob/main/docs/architecture.md)「三之一」。

## 自定义震荡池、蓝图与基地差异

自定义震荡热能池面向不同玩家的蓝图和产线配比，而不是假定每个基地拥有相同的中、高容武陵电池产出、设备容量和最优档位。不同玩家有不同的供电结构、储能节奏和配方占用：本项目允许按自己的蓝图配置投料上限、燃料、启停和锁定偏好，再连同其它基础参数进行分享。停用但保留投料的配置是用户有意继续编辑时应保留的草稿，不应被静默删除、替换燃料或重设投料；无法证明无损传输的配置则应明确失败，而不是悄悄换成 `ore` 或其他参数。

### 早期储电与建议边界的区别

玩家提供的基地核心储电经验与当前模型参数同一量级（本项目使用 **100000 J**）。同时，工程保留最低电量 **5%** 与正电量的约束。初期、低功率场景并不能据此概括成所有玩家的发电困难。是否出现低谷仍取决于投料、相位、分区和实际产线；这些保护条件不能解释成所有布局的全局最优或永不熄机。

### 设备压力与设备容量

按当前提供的实测案例，以下几类属性需要区分，而不是用一个固定设备数扣减整个生产线：

| 概念 | 设备压力 | 设备容量 |
| --- | --- | --- |
| 供电桩 | 1 | 1 |
| 中继器 | 2 | 1 |
| 分流器／汇流器、取货口／存货口、热能池 | 各占 1 | 各占 1 |

地图存在**共享的设备压力**，参考用户提供的武陵主基地约 **608**、副基地旧水坝约 **288**。新配方、准入口及其他基建占用也需要纳入考虑。为给不同尺度和布局的基地提供更稳妥的规划参考，我们把现有数值约束视为特定分支的规划预算，而不是任意地图的总设备压力上限。后续再按区域、产能和配方分别核对设备压力与容量，避免把单一固定阈值当作所有基地的通用答案。

以上数据用于说明压力与容量需要分项建模，是后续区域模型研究的事实背景，并非已经完成的全部地区实测汇总。后续可以考虑把分基地压力、容量、配方占用和基建预算分层表达，但本轮不会无证据地统一拆分为全局 48，或擅自重写现有求解器预算。

### 当前玩法的边界

本项目面向现有热能池玩法，聚焦功率、供给脉冲、投料和储能低谷。1.7 已进入这一玩法的生命周期后段；根据用户核对到的更新前瞻，后续 2.0 内容更偏经营和劳动力分配。此版本并不宣称已适配那些将来的不同经营机制，也不会为了“覆盖每个未来版本”扩张搜索空间。当前工具源码、分享与离线计算仍保持一致口径；未来玩法证据另行立项。

导出的 `DIGE` 码、JSON 和图片是**项目自定义的参数与摆法表达方式**，供玩家参照或在同协议的工具间传递，**不是游戏官方可直接导入的蓝图包**。

当前 Web/PWA 能力以浏览器本地计算、分享和缓存为基础。让工具像本地应用一样被使用，是后续正式验证重点，而不是仅凭缓存文件清单就宣布“离线和安装全部通过”。**计算 Worker（本地求解）与 Service Worker（资源缓存与更新）属于两件不同的事。完整安装、首次无网打开、缓存升级与真机后台恢复，登记为 `v1.12.3 待办`，尚未进入该功能模块的实施阶段。**手动和设备/系统允许的条件下，可通过 PWA 安装到桌面或主屏幕，但不是 Android APK 或云账号、跨设备自动同步服务。

官方游戏和前瞻导航：[Arknights: Endfield 官方网站](https://endfield.gryphline.com/en-us)、[其新闻索引](https://endfield.gryphline.com/en-us/news)。玩法与用户补充案例范围以本文说明为准，不把未完整验证的视频或整局实测曲线写成官方证明。

## 快速开始

```bash
pnpm install
pnpm dev
```

- 本机 `pnpm dev`：`http://localhost:3000`（5173 常被 Windows 保留，故改用 3000）
- Docker 开发（热重载）：`docker compose -f docker-compose.dev.yml up --build`，宿主 3001 → 容器 5173；局域网真机可访问 `http://192.168.1.100:3001`
- 生产镜像：`docker compose up --build -d`，`http://localhost:8080`

> 注意：`http://127.0.0.1:3000` 可能被本机其他服务占用，请用 `http://localhost:3000`。

## 常用命令

```bash
pnpm dev            # 开发
pnpm build          # 构建（产物 dist/）
pnpm preview        # 预览构建产物
pnpm exec tsx scripts/selftest-pwa-cache.mjs # 验证 build 后的真实 PWA 预缓存清单（不代替离线升级验收）
pnpm typecheck      # TS 类型检查
pnpm lint           # Biome 检查（双引号 + 80 列，CI 要求 0 错）
pnpm i18n           # 检查 8 语言同步状态
pnpm i18n translate add <key> --zh .. --en .. --ja .. --ko .. --ru .. --fr .. --de .. --id ..
pnpm i18n changelog create <version> --zh .. --en .. --ja .. --ko .. --ru .. --fr .. --de .. --id ..
pnpm i18n changelog rename <from> <to> --zh .. --en .. --ja .. --ko .. --ru .. --fr .. --de .. --id .. # 规范公开小节版本并保留原条目
pnpm i18n changelog append <version> --zh .. --en .. --ja .. --ko .. --ru .. --fr .. --de .. --id ..
```

## 自测

```bash
# 13 个脚本自测（均由 CI 执行，清单以 .github/workflows/ci.yml 为准）
pnpm exec tsx scripts/selftest-grid-code.mjs          # 电网码往返 + 燃料编码下标稳定性
pnpm exec tsx scripts/selftest-region-limiter.mjs     # 地区 × 燃料限速矩阵
pnpm exec tsx scripts/selftest-i18n-grid-keys.mjs     # 电网码 / 公告 i18n key 完整性
pnpm exec tsx scripts/selftest-osc-budget.mjs         # 设备预算与档位吸附
pnpm exec tsx scripts/selftest-osc-scenarios.mjs      # 震荡池场景
pnpm exec tsx scripts/selftest-matrix-7665.mjs        # 7665W 九宫格回归
pnpm exec tsx scripts/selftest-stage-matrix.mjs       # 分阶段场景 + 独立电池仿真
pnpm exec tsx scripts/selftest-gate-burst.mjs         # 准入口成串放行 + 池脉冲正反场景
pnpm exec tsx scripts/selftest-power-integration.mjs  # 秒级燃烧段与功率积分
pnpm exec tsx scripts/selftest-pool-precheck.mjs      # 池预检、富余阈值与诊断
pnpm exec tsx scripts/selftest-solve-timeout.mjs      # worker 超时、取消与 App 接线
pnpm exec tsx scripts/selftest-pool-adjust-chain.mjs  # 固定冗余档、升降档与投料边界
pnpm exec tsx scripts/selftest-i18n-release.mjs      # 公告版本小节与重复保护

# 以下是一部分 TypeScript 回归示例（当前 CI 共 21 个 .test.ts）
pnpm exec tsx --test src/utils/poolFeedSplit.test.ts src/utils/poolAdjustChain.test.ts src/utils/poolChartSegments.test.ts src/utils/poolPulseRegression.test.ts src/utils/poolOverSupplyRegression.test.ts
```

`selftest-grid-code` 里有一条硬断言：**燃料在分享码里的下标顺序不允许重排**，新燃料只能追加到 `FUELS` 末尾（UI 顺序走 `FUEL_DISPLAY_ORDER`）。命名统一为 `selftest-*.mjs`，不要再加 `_` 前缀；**新增自测必须同时接入 CI**，覆盖说明见 [handover.md](docs/handover.md) 第六节；完整 21 个回归文件以 [CI 注册清单](.github/workflows/ci.yml)为准。

## 项目结构

```text
src/
  App.tsx                # 参数状态、求解调度、超时与调整链提示接线
  components/
    layout/              # Header（顶栏）+ Sidebar/（目标功率、燃料、常驻分层、自定义震荡池、输入源、地区/限速、高级）
    solution/            # SudokuDecisionMatrix/（九宫格）、SolutionList/（摘要/BOM/图表区）、SolutionChart、SolutionDiagram/（流程图/蓝图导出）
    modals/ overlays/ ui/  # 弹窗、加载/改动/提示浮层、通用基件
    PoolAdjustNotice.tsx / PoolAdjustTrace.tsx  # 池预检调整链的结果提示与尝试轨迹
  config/                # site.ts（站点与外链）、game.ts（游戏口径）
  i18n/                  # 8 语言 key + announcement（公告/更新日志）+ qa
  types/                 # calc / matrix / profile
  utils/
    FactoryDesigner.ts   # 求解内核（base 分层 + 震荡枚举 + 仿真 + 双轨）
    factoryDesigner.worker.ts  # Worker 入口：调整链 → 求解 → 池预检 → 建盘
    poolAdjustChain.ts   # 池预检剔光后的有限重试（2000/3000 冗余 → 降/升投料）
    poolBatteryPrecheck.ts / poolFeedSplit.ts / poolChartSegments.ts  # 池电池预检、投料拆分、图表分段
    oscBudget.ts         # 设备预算、档位吸附、瓦数↔投料
    solveTimeout.ts / failureDiagnose.ts  # 求解超时与失败诊断
    constants.ts         # 燃料表、常量、显示顺序
    shareParams.ts       # 分享码位域编解码（bit 槽向后兼容）
    gridCode.ts          # DIGE 电网码 B
    profileStorage.ts    # 本地多槽位存档
    inputRate.ts         # 准入口限速枚举与成串放行到达序列
    regionLimiter.ts     # 地区 × 燃料规则
    decisionMatrix.ts    # 3×3 分桶与 Pareto 排序
    endfieldBlueprint/   # 蓝图 PNG 导出（含精确图表）
    *.test.ts            # TS 回归（tsx --test，CI 执行）
scripts/
  i18n.ts                # 统一 i18n CLI（translate / prune / changelog）
  selftest-*.mjs         # 12 个脚本自测（CI 执行）
  lib/batterySim.mjs     # 自测共用的独立电池仿真
docs/                    # 仅本 fork 维护（不随 PR 提交上游）：架构、电网码、容器与 Linux Web 部署、池调整链语义、维护交接
  dev-history/           # 开发任务书 / 验收 / 待议清单（四位文档版本，见 VERSIONING.md）
```

求解主链路：

```text
侧栏参数 → App → factoryDesigner.worker
  → solveWithPoolAdjustChain()   （初次求解；池预检剔光后按 2000 → 3000 冗余 → 降投料 → 升投料有限重试）
    → FactoryDesigner.solveCandidates()   （Track A 自动常驻 / Track B 纯震荡，签名去重）
    → 池电池预检 + buildSudokuDecisionMatrix()  （Pareto → 3×3 格）
  → 九宫格 + 方案详情 + 蓝图
```

## 已知问题

- Biome 已对齐仓库既有风格（双引号 + 80 列），`pnpm lint` 应为 0 错；不要单方面改成单引号，否则全仓 diff 爆炸。
- 自定义热能池的调整链只调第一个启用池、首个有解即停，不做多池联合调参；已知边界见 [pool-adjust-chain.md](https://github.com/VincentHDLee/D.I.G.E./blob/main/docs/pool-adjust-chain.md)。
- 求解结果对「目标功率刚好卡在两台高功率机之间」的情况只能给硬顶解（例：单用高容武陵电池、目标 7300W 时只有 2×6400+200=13000W）。想精细就配低一档副燃料。

## 多语言规范

`zh` 是唯一 source of truth，任何新增/修改 key 必须一次补齐 8 种语言并用 CLI 写入，禁止手改 locale JSON。更新日志只往**当前大版本**小节追加，不新开小节。

## 部署（Cloudflare Pages）

| 项 | 值 |
| --- | --- |
| Framework preset | Vite |
| Build command | `pnpm build` |
| Output directory | `dist` |
| Node / pnpm | `NODE_VERSION=22`、`PNPM_VERSION=9.13.0` |

`public/_redirects`（SPA 回退）与 `public/_headers`（缓存策略）随构建进 `dist/`。

## 贡献

欢迎提 Issue / PR，但请守住三条：

1. **先开 issue 说清场景**，尤其是求解内核改动（涉及分享码兼容与分桶口径）。
2. **新燃料只能追加**到 `FUELS` 末尾，UI 顺序改 `FUEL_DISPLAY_ORDER`。
3. 涉及文案必须 8 语言齐全；提交信息用 `feat|fix|chore(scope): 英文祈使句`。

## 致谢

- [djkcyl](https://github.com/djkcyl)：原项目作者，求解器与整体产品设计的起点。
- [Well2333](https://github.com/Well2333)：核心算法、蓝图 SVG 图标。
- [Starficz](https://github.com/Starficz)、[gander03](https://github.com/gander03) 等：上游 issue #2 里关于回灌分流与能量泄漏的公开推导，是本领域最有价值的一份资料。
- 所有在 issue 区留下使用场景的玩家。

## License

MIT，与上游一致。
