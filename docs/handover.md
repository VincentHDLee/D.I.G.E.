# v1.12.1.0 维护交接

应用规范版本：**v1.12.1.0**（用户明确指定的四位发布标记；游戏 1.7 口径）
已验收开发轮次：v1.12.0.2｜验收日期：2026-11-28｜[版本规则](dev-history/VERSIONING.md)
当前阶段：**v1.12.1.0 已验收、已发布并更新 PR #18**。fork `main` 在 `aa61d7a`，quality 通过，演示站已核实 v1.12.1.0；上游分支在 `7fcfffc`，[PR #18](https://github.com/djkcyl/D.I.G.E./pull/18) 已刷新说明，等待上游 workflow / 评审，不冒称已合并。后续待办以第九节为准。代码基线 `f423084`。上一轮 v1.12.0.1 已验收并推送，过程见[任务文档](dev-history/2026-11-27_CI修复与池调整语义固化方案.md)。

本文给后续维护者：产品与代码现状、关键接口、设计取舍与已知坑。

## 当前优先：upstream v1.12.1 整合（2026-11-30）

- 已在专用本地分支 `integrate/upstream-v1.12.1` 完成合并，本地提交 `2d40e80`；吸收的是正式发布 `21c2a0a1f1b98ebe5f494ee8cff756c40d770f79`（PR #20）。#18 实际为 CLOSED，不是直接 MERGED；功能另有 #19 整合。
- 未完成渐进工作先保存在 `a7a60e2 wip: checkpoint bounded search before upstream merge`，原 `main` 在 `e1c4d38`。这不是完成渐进功能或发布的承诺，未改 `fork/upstream-pr`。
- 已完成按功能的冲突融合：采用上游高精度分享编码、实际调整参数、旧请求清理保护、移动分享层级、离线更新和依赖升级；保留我方多池拆分、原始周期/精确日志、负相位、联合候选签名、共享 8 秒/18 次预算、本机端口/Docker/Capacitor 和 canonical 地址。
- 新增单池剩余预算校验：零余量不能经过归一化恢复成 48，零头结束后也复核总费用。没有绝对采信上游跨分支 48 总预算；其核心在同组 5965W 参数下直接求解为 0，具体详见[整合差异与实测](dev-history/2026-11-30_upstream_v1.12.1_代码整合与差异核验.md)。跨分支总量约束待游戏证据再定。
- 本轮自动验证：12 个自测脚本、14 个 TypeScript 文件 **102/102**，8 语言各 336 keys、类型、lint、冻结锁和生产构建通过。PWA 1.3.0 生成 28 项 precache（1541.60 KiB）。
- 普通 worker 的 solve/result 流程保留。渐进 worker/批次/App 全生命周期尚未完成联调，不能把 helper 测试当成上线或真实吞吐验证。手机手势、真实断网更新、游戏截图对照尚未覆盖。

后续在专用整合文档中核对选择、未采用项及继续开发事项；不得把本分支默认冒称可推送的主干或新的 PR。

## 渐进 worker / 客户端生命周期（已实现并完成本轮浏览器验证）

- 阶段功能提交：`c2003f0 feat(search): deliver bounded progressive results`。当前仍在本地 `integrate/upstream-v1.12.1`，未推送或发布。

- 本轮在 `integrate/upstream-v1.12.1` 继续 v1.12.1.2 的有限扩展。12 个自测脚本、15 个 TypeScript 回归文件 **109/109（27 suites）**，两套 TypeScript、Biome、语言同步和生产构建通过；真实 worker 与 390×844 浏览器页面已验证首解、增量、取消和空解。手机真机与游戏对照仍未完成。
- `progressiveRunClient.ts` 独立于 React，接收旧单次 `result` 和新的 `first_result / update_result / search_complete`，校验预算、批次、同批引用与签名。空首解直接结束，后续错误保留已到达首解；完成只合入受限增量，不恢复默认格来抢占用户选择。
- App 以每个新 worker 作为请求代次，使用实时 `selectedIndexRef` 保持用户格位。首解到达即隐藏加载遮罩，但整轮 promise 不在 that first_result 就 resolve；只有完成、取消、错误或 timeout 才进入统一 finally 并终止 worker。
- 输入对象追踪版本。a run 期间用户再次编辑时，旧批结果不能把新的 dirty 状态清掉；同一输入版本仍保留原来正常 clear-dirty 的效果。取消只结算被取消 run，不覆盖新的 worker。
- worker 仍是共享 8 秒 / 总共最多 18 次（含原链），每条新变体各从这里扣除；并且一 worker 只负责一次完整搜索，没有并发搜索池。普通 `progressive` 未显式开启时，仍按原来单次 `result` 返回。
- 展示与分享继续跟随 `effectiveParams`，matrix 的排序、右上纯常驻特权和右下死格不变。没有恢复取点或均值拟合的图表逻辑，没有新增移动端常驻按钮。
- 真实 worker 已确认 legacy 单条 result、首解先行、受限增量、`cancelled` 和 `no_solution`；页面在 390×844 视口实际完成计算后隐藏加载遮罩。取消按 attempt 粒度检查，进行中的同步求解可以完成，不能承诺精确墙钟中断。后续仍需实际手机手势、真实离线更新和游戏曲线对照，不把桌面视口或自测数据当成真机/游戏验证。
- 补充实际页面验证已覆盖**用户选格保持**：用户点击非默认 `(0,2)` 后，收到下一批增量以及最终完成时仍为同格；同格内容可从 7700W 更新至 6490.1W，不能误把换对象当成丢选择。也得到原始无解的真实可见诊断和正常 finish，详见[选择与取消补充验收](dev-history/2026-11-30_v1.12.1.2_渐进选择与取消补充验收.md)。手机端的浮层决策盘通过 portal 挂载到 body，不应把 main 内找不到盘误当 UI 问题。补充验证了真实 touch 事件：标题栏实际拖动 `dx=-8、dy=35`，盘外触控不关窗，320×568 视口下实际触控关闭按钮成功；这是桌面触控模拟，不是真机验收。

## 生产 PWA 离线重开（已获临时本机预览授权）

- 只在用户授权的 `127.0.0.1:4173` 临时运行当前 dist，已验证生产 `sw.js` active/controlled 与实际缓存；缓存包含 `factoryDesigner.worker-AgjD5waM.js`。开发 3001 及其 PWA 禁用状态未改变。
- 真实 offline 后，未缓存资源报 `net::ERR_INTERNET_DISCONNECTED`，随后重开页面正常渲染并完成真实 Worker 的 **1 首解、6 个受限更新、7 个最终有效解、18 次总尝试**。结束为 `attempt_limit`，不是全局最优。
- **临时预览已停止，4173 已释放。** 不要把后续手册写成继续访问该端口，也不要把它当成手机环境。已缓存离线首次打开和数值仍不是手机与真实游戏验收。详见[离线重开补充验收](dev-history/2026-11-30_v1.12.1.2_离线重开补充验收.md)。

## 一、仓库状态

| 项 | 值 |
| --- | --- |
| 上游仓库 | `https://github.com/djkcyl/D.I.G.E.`（基线 `2b454a5`，游戏 1.5 之前的口径） |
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

- 编解码后强制 `maxWaste=1000` / `minBatteryPercent=5` / `maxBranches=4`。
- 字段顺序与 bit 宽度**不可改**，只能末尾追加可选字段（`phaseOffsetBranch4`、`inputRateLimitPerMin`、`excludeItemGateLimiter`、`autoPlanBasePools`、`multiFuelMode`、`factoryRegion`）。
- 燃料用**数组下标**编码：新燃料只能追加到 `FUELS` 末尾，`selftest-grid-code.mjs` 有硬断言。

### 常驻层

- `manualBaseLines`（`{ id, fuelId, count }`）由侧栏 `BasePowerBuilder` 编辑；分享尾部 `_hasBase + baseN Fuel/Count` 已覆盖，老码缺失时走默认；profile 参数透传保存。
- `autoPlanBasePools`：`true` 自动补齐、`false` 不补、`undefined` 走旧 floor 语义。

### 主题

`src/utils/useTheme.ts`：`dige_theme`，未手动覆盖时 6:00–18:00 light，否则 dark；切主题必须让 Chart.js 重绘。

## 六、测试与检查

```bash
pnpm run i18n translate                             # 8 语言同步（337 keys）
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
- [`docs/docker-apk.md`](docker-apk.md) — 容器与 APK
- [`docs/pool-adjust-chain.md`](pool-adjust-chain.md) — 固定冗余档、升降档、预检与 UI 语义
- [`docs/dev-workflow.md`](dev-workflow.md) — fork `main` 开发 → 过滤 `docs/` 生成 `upstream-pr` → 上游 PR 的流程
- [`dev-history/VERSIONING.md`](dev-history/VERSIONING.md) — 开发文档日期、四位版本及升级规则
- [`dev-history/README.md`](dev-history/README.md) — 任务书、验收报告、待议清单的日期版本索引

## 十一、自定义震荡热能池（v1.12.0 新增）

- 侧栏 `OscillationPoolField` 管理 `params.oscPools[]`（`fuelId` / `enabled` / `deviceLimit` / `maxPerMin`）。
- 求解器构造时把每个池拆成「满速带 + 余量震荡」：`oscBudget.poolPowerForRate()`。满速带每满 1.5 个/分（源矿 7.5）一台，结构为取货口 + 3 分器串联 + 热能池，**不放存货口**；余量按 `2^a·3^b` 吸附成一条震荡支路。
- 池功率从 `targetPower` 里扣除，`deviceBudget = 48 − 池设备占用` 留给系统震荡；分支枚举与排序都受该预算约束。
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
