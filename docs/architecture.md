# 架构与代码说明

> P1-02 至 P1-04 · 4e3856b。普通固定全零，高级可开启自动，每候选最多 5 组，自动不覆盖手填。渐进选择专项 15/15，全项目 36 文件 281/281，类型、30 文件 Biome 与八语通过。统一测试目标 dige-dev 3001，回退分支 backup/task7-before-3001。

> P1-02 · task7/p1-02-search · 4a866a4。步骤 5 已部署 dige7-search，127.0.0.1:17706 首页与五项资源逐字节一致。17701–17706 均 healthy、首页 200。有限搜索不保证全局最优。待浏览器手测采用与重算后选中项，下一项 P1-03 渐进结果保留选择。回退使用 17705。未发布。

> P1-01 · task7/p1-01-ranking · 8b745a6。固定 5 W 档内先按仿真余量分档，副燃料按固定万分位比较。7665 默认由单路 14.8% 改双路 15%，多三个分流器。8375 第二行首格由 10.2% 改 15%，浪费 12.96→16.67 W。5800 不变。比较器 5 测、候选与推荐快照、类型、翻译、变动代码 Biome 和构建通过。17705 首页和五项资源一致，待手测。

> P0-04 · task7/p0-04-phase · fe7316e。PhaseTrial 按生效参数重放当前方案，系统相位可试调，自定义池保持自身相位。启动检查原预热窗口，负数为理论缺口。稳态独立从满电重放末周期两次，净亏电不报稳定值。每路预填一颗仅为试算假设，默认冷启动不变。6 项专项测试、三组原快照、八语、类型、变动代码 Biome、构建通过。17704 首页及五项资源一致，待手测。

> P0-01 · task7/p0-01-loss · d97fb6d。普通单支按设备预算取最低平均功率。预算 48 下武陵高容 D32768 为 3.90625 W。3000 W 向下取 D48，耗用 21。10 项单测、预算自测、类型、变动文件 Biome、翻译、构建及三组原快照通过。127.0.0.1:17701 首页及五项资源一致，待手测，未发布。

面向接手维护的人：这个工具由哪几块拼起来、求解是怎么算的、哪些东西**不能动**。
应用版本：`dige@1.12.2`（游戏 1.7 口径，用户明确指定）｜现行数据层修订：v1.12.1.6｜最早记录日期：2026-11-27｜本轮同步：**2026-12-05（模块合规化收口，游戏 1.7 口径开发到此为止）**。
文档版本与应用包版本分开管理，见 [开发文档版本规则](dev-history/VERSIONING.md)。
本章说明现行架构与不变量；最新实现提交、验收计数和实际待办另见 [CURRENT_STATE.md](CURRENT_STATE.md)。本次同步校正公开版本元数据的显示方式，不改变求解、分享协议、存档业务参数与功率口径。公开应用版本和内部开发轮次分离，四位内部任务编号不直接作为公开应用或 upstream 发布号。

### 公开应用版本源

[`src/config/version.ts`](../src/config/version.ts) 从根 `package.json` 导入 `pkg.version`，导出共享的 `APP_VERSION`：

- [`Header.tsx`](../src/components/layout/Header.tsx) 的 `v{APP_VERSION}` 和 [`main.tsx`](../src/main.tsx) 的 Sentry `release` 共用该来源。
- 旧的启动时 `__APP_VERSION__` 注入和全局类型声明已移除，避免 dev server 继续保留旧定义、公告 JSON 却已经热更新的错位。
- 当前公开应用版本使用三位 `x.y.z`，不与内部开发记录的完整四位编号混用。不要从内部轮次机械推出公开应用或 upstream 版本。
- 开发与生产渲染以同一份清单为依据；不要只核对另一个工作树或旧 dist 的常量。实际 3001 已验证页头为 `v1.12.2`，公告新、旧小节分别为 `v1.12.2`、`v1.12.1`，旧四位标签不再显示。

公告 `create / append / rename` 共用三位公开版本校验。`rename` 只规范版本键与对应完整语言标题，保留原条目和默认展开状态；[`selftest-i18n-release.mjs`](../scripts/selftest-i18n-release.mjs) 同步断言八语言小节和页头版本源。

## 历史附录：比例供能 MVC（已移除）

该专题已[归档](archive/README.md)，本节仅供追溯。当前求解从下一节「一、整体数据流」开始。

补充候选：[Route C（比例常驻基底 + 局部精调）](reviews/2026-12-02_mixed-fuel-ratio-review.md)。该路线允许使用整数比例常驻带（包括 0 组）承担已知基荷，再对余量分支或少量无回压模板进行局部求解，最终只做一次完整系统仿真。它是现有满速带与余量支路之上的组合策略，不是第三个燃料模型。

这条候选必须显式检查：基底组数、剩余缺口、发电过量与浪费窗、各组分真正的供给结余、二次计算基地供电的重复风险，以及混带末端的实际物流与相位。例子中 `1中＋1高` 满速组加基地供电为 9800W；如目标为 8515W，多出的约 1285W 已超过默认 1200W 窗口，不能强制作为该目标的基底。它需要保留 g=0 的分池或其他精调路径。

它目前仅是候选建议与待验证图纸方法，未实现为当前 API，也不等于已证明能在任意基地摆放。

> 本节仅记录[多燃料比例供能的 MVC、复杂度与布局比较草案](mixed-feed-mvc.md)，不改变下方现行架构与数据流。

用户补充指出，参考混带线路的末端并非只有一台池，还由分流器、物品准入口和热池构成。混带模型需要保留这些节点及队列、区间和相位，而不能只用全局输入比例推断每个末端的燃料构成。全厂 `1:1` 不等于每个热池 `1:1`；分支轮转、准入口成串放行及燃烧相位都可能改变每个支路的实际到达分布。其结构枚举与摆放开销必须加入分流树、档位和初始相位的变量，不能仅凭共享队列推断一定更省。

建议把比例与供给模型、两种建设方式及共享系统仿真归入 Model；把请求归一化、Worker 请求 ID、截止与取消、渐进结果、选择保持和分享守门归入 Controller；把整数比例解释、产量/消耗对比和布局指标归入 View。燃料类型在输入模型中不硬编码为两种，但实际构造仍需服从已知池槽、支路、设备预算与周期约束。

首个方案候选为“多路分池 + 共享比例约束 + 一次完整系统仿真”，混带保留为待真实机制验证的构造策略。此顺序是依据可验证性与实施风险的规划选择，不宣称分池在每个地图上都更省设备或总时间更短。

评审回收补充：归一化、严格比例谓词、事件仿真、Pareto 比较和协议校验应由**共享的纯 TypeScript 领域模块**作为唯一实现，供 Worker 与主线程复用。Controller 仅承担请求标识、预算与取消、编排和选择状态，不再复制另一套主线程物理裁决。新增配比组的状态身份还需覆盖组分向量、分母/拓扑和各相位及初始控制状态。

当前代码没有由此附录获得新的 N 燃料求解接口、界面、分享字段或游戏内证明。用户提到的 `100000 J + 0.5 高武电量耗尽`作为后续启动与完整周期验收场景，不据平均值或短期窗口推断长期不断电。

## 一、整体数据流

```text
CalcParams（侧栏 / 分享码 / 存档）
  ↓  App.runCalculation
  ↓  Web Worker: factoryDesigner.worker.ts
solveWithPoolAdjustChain()（初次与预检剔光后的有限重试）
  ↓  FactoryDesigner.solveCandidates()
  │    ├─ Track A：常驻自动补齐（高级模式显式关闭时跳过）
  │    ├─ Track B：autoPlanBasePools = false  （纯震荡 / 手动常驻）
  │    └─ 合并候选 → _buildOutputSignature 去重
  ↓  filterByPoolBattery()：完整候选上做池电池预检
  ↓  buildSudokuDecisionMatrix() → 3×3 格 + defaultSelection
  ↓  { solutions, matrix, defaultSelection }
SolutionList / SolutionChart / SolutionDiagram（蓝图 PNG 导出）
```

参数来源有三条，优先级从高到低：URL / 电网码导入 → 本地存档 → `DEFAULT_PARAMS`。
启动参数与显式链接 / 电网码导入由 `App.tsx` 调用 `normalizeProfileParams()`；`profileStorage.ts` 的读取与保存复用同一纯函数。它负责已知容器与条目的防护、缺省池深拷贝、确定性 ID 收尾及未知字段透传，**不是求解规则重排或分享协议验证器**。日常 UI 编辑、求解请求和 URL 会话的自动保存生命周期保持原样，不为每个按键再造一套参数状态。

直接调用 `FactoryDesigner.solve()` 只走核心双轨求解和建盘，不走 worker 的池预检调整链。具体边界见[自定义池预检调整链](pool-adjust-chain.md)。

## 二、求解内核（`src/utils/FactoryDesigner.ts`）

> 拆分完成（2026-12-05）：`FactoryDesigner.ts` 从 **2145 行降到 760 行**，只剩参数解析、构造与对外 API。
> 求解逻辑全部拆成九个模块，依赖一律通过接口或参数显式传入，不再读 `this`：

| 模块 | 行数 | 职责 |
| --- | --- | --- |
| `simulation/powerCycleSimulator.ts` | 446 | 周期仿真内核、仿真常量与结果类型 |
| `simulation/solutionOutput.ts` | 344 | 燃料 BOM、常驻明细与 `SolutionResult` 组装 |
| `solver/oscillatingPlans.ts` | 180 | 单燃料震荡方案枚举（含支路池上限表） |
| `solver/mixedOscillatingPlans.ts` | 200 | 主副燃料混合枚举（共享 300 次仿真预算） |
| `solver/mixedSolution.ts` | 90 | 混合方案组装 |
| `solver/poolSimulation.ts` | 105 | 自定义池的二次仿真（脉冲供电复查） |
| `solver/branchOptions.ts` | 96 | 支路裁剪、限速器转换、零速率判定 |
| `solver/baseConfigs.ts` | 72 | 纯常驻配置枚举 |
| `solver/solverHelpers.ts` | 33 | 候选去重签名 |
| `solver/oscillationPipeline.ts` | 240 | 编排：按发电方式选候选族、去重、组装 |
| `blueprint/branchBlueprint.ts` | 82 | 蓝图零件组装（主类再导出，外部路径不变） |

每一步都由 `selftest-solver-snapshot.mjs` 的候选集合指纹兜底（204 / 582 / 1228 三个场景），
拆分前后指纹逐字一致。

拆分原则：**依赖显式化**——搬出去的函数通过接口或参数接收输入，不再读 `this`；
主类保留一行委托，调用点零改动。

至此求解侧**没有待拆部分**：原先列在「尚未拆分」里的 `calculateOscillatingPlans`、
`calculateMixedOscillatingPlans`、`_applyPoolSimulation`、`runOscillationPipelines`
已经分别落进上表的 `solver/oscillatingPlans`、`solver/mixedOscillatingPlans`、`solver/poolSimulation`
与 `solver/oscillationPipeline`，`FactoryDesigner.ts` 只留参数解析、构造与对外 API。

**输入被归一化。** `minBatteryPercent = MIN_BATTERY_CUTOFF = 5`，分支枚举参数 `PARAM_LIMITS.MAX_BRANCHES = 4`。`maxWaste` 采用以下规则，不再一概忽略外部值：

- `SEARCH_MAX_WASTE = 1200`（`src/types/matrix.ts`），是默认搜索基准；
- 只有外部 `params.maxWaste` 为有限数值且**大于 1200** 时才采用它，其他情况继续用 1200；
- 显式的大窗口也参与常驻台数枚举 / 震荡剪枝和仿真后接收；无池纯常驻 hard-top、`poolOverSupply` 另有明确例外。

分享码里的 1000 / 5 / 4 是历史槽位。1000 实际仍映射为 1200；求解器不会用它缩窄搜索。池预检剔光后的绝对放宽档在 `poolAdjustChain.ts` 中固定为 [2000, 3000]，见下文三之三。

**常驻层（base）** 由 `calculateBasePower()` 产出：

1. 核心 200W 恒定；
2. 手动常驻行（`manualBaseLines`，每行一种燃料 + 台数）；
3. 自动补齐：`floor((target - core - manual) / 主燃料功率)`。

**震荡层（oscillating）** 以 `base` 为底，枚举 `gap = target - base` 之内的分支：

- 分支功率 = `燃料功率 × 燃烧时长 ÷ (输入间隔 × 分母)`；
- 分母只取 `2^a × 3^b`（二分器/三分器串联），限速器把等效分母扩成 `5·2^a·3^b / k`；
- 每路分支再叠相位差（0~16 格）；
- 组合数按路数设池子（1 路 48 / 2 路 36 / 3 路 20 / 4 路 12）防止爆炸。

**仿真校验**（`PowerCycleSimulator`）：逐秒推进电池电量（容量 100000J），要求全程不低于 5%、不出现提前耗尽，并输出周期、均值功率、方差、最小蓄电量。

**稳定排序 / 分桶**（`src/utils/decisionMatrix.ts`）：比较用浪费先按 5W 取固定档位，再依次比较分流器数、分支数、副燃料震荡速率、方差；若这些维度完全相同，最后用既有 `buildCandidateSignature()` 作确定性收尾。行 = 1~3 路取货口，列 = ≤100W / 100~500W / >500W；右下角（3 路 × 千瓦）是物理废解，永不填。不能把「waste 差值不大就继续放下级成本」嵌在第一级判断里，因为可借此形成顺序循环。固定档位只用于稳定比较，不修改候选真实 waste、求解预算、投料或仿真值；(0,2) 的纯常驻特权和 (2,2) 的废格均保留。

## 三、燃料与规则

- 燃料表在 `src/utils/constants.ts` 的 `FUELS`。**新增燃料只能追加到末尾**：`shareParams` 用数组下标做 5 bit 编码，插队会让老分享码静默解成别的燃料。
- 下拉顺序由 `FUEL_DISPLAY_ORDER` / `*_DISPLAY` 单独控制，与编码顺序解耦。
- 地区规则在 `regionLimiter.ts`：`free` 全放行；`wuling` 全放行；`valley` 只允许源矿 + 谷地电池 + 自定义燃料使用准入口限速，武陵电池仅满速分流并给跨区提示。

## 三之一、游戏特性：物品准入口是「成串放行」的限流器

> 本节记录的是**游戏本身的行为**，不是本仓库的设计选择。求解、仿真、预计算、蓝图都必须以此为准。

物品准入口（Item Control Port）设到 `6n` 个/分钟（n = 1..5）时，**不是**把物品间隔均匀拉长到 `5/n` 倍，而是按传送带格位成串放行：

- 以 5 个传送带格位（`5 × BELT_INTERVAL` = 10s）为一个限流周期；
- 每个周期内**连续放行 n 个**物品，随后**空 5−n 个**格位；
- 例：6/分 → `■□□□□`；12/分 → `■■□□□`；18/分 → `■■■□□`；24/分 → `■■■■□`；30/分 = 满速 `■■■■■`；0/分 = 全空。

| 档位（个/分） | n | 单周期（10s）格位序列 | 平均间隔 | 实际间隔 |
| --- | --- | --- | --- | --- |
| 6 | 1 | `■□□□□` | 10s | 10s（恰好均匀） |
| 12 | 2 | `■■□□□` | 5s | 2s, 8s 交替 |
| 18 | 3 | `■■■□□` | 3.33s | 2s, 2s, 6s |
| 24 | 4 | `■■■■□` | 2.5s | 2s×3, 4s |

对求解器的影响：

1. **平均投料量不变**：长期均值仍是 `6n` 个/分，所以按均值算的分支平均功率、燃料 BOM 口径不受影响；
2. **到达时刻不均匀**：下游分流器按到达顺序轮转，成串物品会被分到相邻支路，单台热能池看到的间隔是「成串 + 长空档」，长空档里会断烧；
3. 因此 `5·2^a·3^b / k` 这个「等效分母」只能用来算**均值**，**不能**用来生成仿真里的到达时间序列；仿真必须按「先生成 5 格周期的放行序列 → 再按分流树轮转分发」逐格推出每台热能池的到达时刻；
4. 周期 LCM 要把 10s 限流周期算进去；
5. 最低蓄电量、是否断电、相位差的最优值都会因此变化——旧的均匀模型会**高估**限速分支的平稳度（实测：方案页显示 5988.9W，游戏内电能报告发电功率只有 5880W 且有明显锯齿）。

## 三之二、自定义震荡热能池

「自定义震荡热能池」是把玩家自己规划的震荡池当作**一条特殊常驻**接进求解器：功率从目标缺口里扣除，但**不改变**主/副燃料的枚举逻辑。

### 数据流

```
侧栏 OscillationPoolField（oscPools[]）
  → FactoryDesigner 构造器逐个 poolPowerForRate()
      ├─ 满速带：每满 1.5 个/分（40s 电池）算 1 台满速热能池
      ├─ 余量：剩余投料量按 2^a·3^b 吸附成一条震荡支路
      ├─ poolPower / poolDeviceCost / poolSegments / poolFuelStats
  → 剩余 target = originalTargetPower − poolPower；每个池分别校验满速带与余量支路的设备费用
  → solve() 结果里把池功率按「满带常量 + 余量方波」加回展示值
  → BOM / 燃料消耗表 / 流程图 / 周期图表
```

### 满速带的设备口径

- 每满 1.5 个/分（源矿 7.5 个/分）= 1 台满速热能池，**不放存货口**；
- 结构：取货口 1 + 3 分器串联 n 个 + 热能池 m 台，`n = ceil((m−1)/2)`（三分器带左右 + 前，n 个带 2n+1 台）；
- 单取货口理论最多喂 20 台（30 个/分 ÷ 1.5），超过就拆多条取货口；
- 设备占用：取货口 1 + n 个分流器 + m 台热能池（满速带不放存货口）。

### 余量震荡支路

- 余量投料按 `2^a·3^b` 吸附到可运行的最近档位（可运行下限见 `oscBudget.singleBranchRange`）；
- 设备占用按实体计：取货口 1 + 存货口（用三分器 2 个 / 全二分器 1 个）+ 热能池 1 + 二分器 ×3 + 三分器 ×5 + 汇流器 ×1（限速器 +1）。

### 与求解器的边界

| 关系 | 说明 |
| --- | --- |
| 目标功率 | `targetPower` 先减去池功率，求解器只算剩下的缺口 |
| 设备预算 | 按**每个池自己的** `deviceLimit` 计算：先验证满速带，余量大于 0 才寻找零头支路，最后复核满速带 + 余量不超此池上限。缺省/非法上限归一为 48 是每池缺省，不是把所有系统分支合计强压进 `48 − poolDeviceCost`。跨池/跨分支总量的规则尚未获得游戏证据确认 |
| 排序 | 分支候选先按设备占用、再按分流器数排序 |
| 结果展示 | `avgPower` / `powerLog` / `poolPowerLog` 都会加回池功率；waste 口径不变 |
| 拆分记录 | `solution.poolFeedSplit[]` 在全部候选的统一收口挂载：实际投料、单台满速、常驻台数、零头、设备占用 / 上限；无启用池则不写 |
| 纯常驻方案 | 系统无震荡分支时，用池的周期（各段 LCM，封顶 600s）合成 `powerLog` / `batteryLog`，否则图表只有一条直线 |

### 分享码字段（尾部可选组）

| 字段 | 位宽 | 说明 |
| --- | --- | --- |
| `_hasPools` | 2 | 是否存在池配置 |
| `poolN Fuel` | 5 | 燃料（数组下标，只能追加） |
| `poolN Rate` | 10 | 投料量 ×10（0.1 个/分精度，最大 102.3） |
| `poolN Limit` | 7 | 池的设备上限（最大 127） |
| `poolN Enabled` | 2 | 开关状态，关闭时保留配置 |
| `_hasBase` + `baseN Fuel/Count` | 2 + 4×(5+4) | 手动常驻行 |

老码不带这些位，解码时缺失即走默认。当前还可在原布局末尾追加 `_wideConfig`：必要时用 `widePoolN RateHigh + widePoolN RateLow` 存 Float64 投料；`widePoolN Limit`、`wideBaseN Count` 为 53 位扩展，以上表中的 Legacy 字段用于兼容旧格式。另用 `maxWasteWide`（16 bit）恢复大于 1200 的冗余上限。

因此需区分兼容默认值、分享精度和求解归一化：旧链接/默认仍使用原来的档位；真正解码后 `minBatteryPercent` / `maxBranches` 为固定兼容值 `5 / 4`，`maxWaste` 为 1000 或满足条件的宽值。任意设备字段可保存更大的值，不等于单池和分支运行时的约束随之放开；投料十分位精度与求解器仍有自己的归一化逻辑。

本返修另在每池新增尾部可选 `poolN LockFeedRate`（2 bit），位于此前附加字段之后。缺失或 false 表示不锁定；true 表示实际采用的投料必须匹配用户当前输入的十分位档，载入锁定配置时也显式归一化。旧 `preferUse` 只作历史试验数据兼容，不升级为硬锁定。前端的默认保留意图是独立的选择层：已启用且燃料/投料有效的池均参与，在已有真实合法解中优先保住全部相关意图，不删减其他候选，也不改写实际工厂候选。

界面按实际与原投料给出绿（不增投）/黄（增投）/红（未保留指定池）提示，并显示原值、实际值、额定和实际池均值、溢电与低谷。**这部分已通过 44 项相关回归、类型检查、lint 与生产构建，并由用户在当前场景手动确认；但不是任意输入或游戏行为的全面验收。**


## 三之三、池预检后的有限调整链

只有初次原始候选非空、但 `filterByPoolBattery()` 把完整候选全部剔除时，worker 才进入调整链。每轮仍要执行求解、预检、建盘，首个有解即停。

```text
base = max(1200, params.maxWaste)
投料按原值尝试 [2000, 3000] 绝对冗余档
  → 恢复 base，首个活动池每次降 0.1/分，直到 0
    → 恢复 base，首个活动池每次升 0.1/分，直到合法满速上限
```

- 只在 `base < tier` 时尝试对应冗余档，不把放宽档和改变投料做笛卡尔积；不保证跨所有档位的全局最优。
- 只调第一个活动池。原始候选为空、预检未剔光或预检因异常 fail-open 时不会进入。
- 投料归一化到整数十分位，不截到 1.5/分；每满一台满速就多一条常驻带，零头继续震荡。升降档在当前满速带边界内有限尝试，计划最多 17 步（另加 initial），不让异常大输入生成长数组。
- 降档 / 冗余放宽可套用参数，只标脏，不自动求解；升档仅提示成立条件。兼容分享的旧槽为 `maxWaste = 1000`；大于 1200 时由 `maxWasteWide` 尾部字段保留。Profile 透传的是实际采用参数，不能把旧默认槽当成一律无法放宽的上限。

完整触发条件、预检公式、CI 与历史接口边界见 [池预检调整链语义](pool-adjust-chain.md)。

### 渐进式出解的预算与签名基础（v1.12.1.2 阶段一）

- 阶段一 `73da5af` **仅完成纯函数辅助**，没有增加 worker 消息或修改 App 生命周期；普通求解仍由 `factoryDesigner.worker.ts` 一次性返回并终止，保持现有 10 秒硬超时和取消顺序。
- `src/utils/progressiveSearchBudget.ts` 提供 `createSearchDeadline(startedAtEpochMs)` 与 `readSearchBudget({ usedAttempts, deadline, now? })`。共享时间使用既有 `POOL_ADJUST_BUDGET_MS = 8_000`，共享次数直接读取 `POOL_ADJUST_ATTEMPT_LIMIT = 18`，它来自原链 `1 + 两个冗余档 + 15 个投料步`，不是每个新批次重置一次。
- 预算结果包含 `canContinue`、非负的 `remainingMs` / `remainingAttempts` 和原因。第 17 次后最多剩一次；第 18 次、超过次数或已经到达绝对截止点均停止。无效时钟、负数 / 非整数 attempt、NaN / Infinity deadline 保守返回 `reason="invalid_budget"`，不能转化为无限预算。有效时钟可为测试注入，实际时间族是 epoch 的 `Date.now()`。
- `src/utils/candidateSignature.ts` 把原 `FactoryDesigner._buildOutputSignature()` 的字段组合实现抽成共享纯函数，私有入口仅作薄委托，保留分支燃料兜底、限速缺失、排序字段与一位小数口径。缺省不改变求解、池预检或原始候选顺序。签名字段是既有候选去重口径，不是全局最优证明。
- **限制**：预算判定不调度搜索；一次同步 `FactoryDesigner.solveCandidates()` 依然不能在内部被取消。跨 `postMessage` 的方案对象引用不属于同一引用域，后续增量必须以消息内部引用及矩阵槽位处理，不能跨批次 `indexOf` 比指针。

### 当前渐进 helper 与普通生产入口（2026-11-30 整合状态）

- `progressiveMatrix.ts` 只接受每格经过规范签名校验的候选和最多 8 个有效解引用，沿用矩阵排序、纯常驻右上特权及右下死格，并从用户原坐标重映射 sorting 后的 index，不把跨消息对象当同一指针。
- `progressiveSearchPlan.ts` 产生有限变体，保留首选池首次有效参数，其他池使用各自投料/满速带基线；`progressiveSearch.ts` 使用同一个绝对 deadline 和累计尝试数，不重置独立批次预算。
- `factoryDesigner.worker.ts` 保持可选 `progressive=true` 的 `first_result / update_result / search_complete`；普通调用仍返回单次 `result`。App 已显式开启渐进请求，并在接收层 `progressiveRunClient.ts` 维护单轮消息状态、预算、同批引用和完成/取消的错误边界：首解即发可见，完成才结清，取消或错误不破坏现有有效结果。
- App 以每个新 worker 作为一轮身份，途中所有事件先校验 worker 身份；实时 `selectedIndexRef` 保留用户格坐标。输入版本变更后，旧结果不能把新输入的 dirty 状态清除。后台扩展中首解即收起遮罩，但 `runWithSolveTimeout` 直到完整结束才 resolve，默认 10 秒超时与新一代 cancel/terminate 语义保持。
- 初次调整链和渐进批次分别把实际采用的 `effectiveParams` 附给最终保留的方案，后续池图、蓝图、分享沿用该参数，不用旧输入冒充调整后的方案。`wasteRelax` 不改变池投料原值。
- 比例供能的历史 Worker 链已移除，旧协议的兼容边界见[移除方案](dev-history/2026-12-04_移除比例供能模块_方案.md)。
- 余量预算先扣满速带，`remaining > 0` 才搜索零头支路，并复核 `bands.cost + remainder.cost <= deviceLimit`。没有采用尚未获得游戏证据的跨分支总设备 48 扣减；复产回归包含 5965W 池蓄电数据及原来的 7665W 矩阵、1274 候选和 8 个格位解。
- **分母枚举只走 `2^a·3^b` 表**（2026-12-04，`oscBudget.denominatorsUpTo`）：设备上限 48 对应分母上限 32768，其中合法分母只有 84 个；`matchDenominator` 与 `singleBranchRange` 不再按整数逐个筛。`singleBranchRange` 另按「燃料 + 设备参数」备忘，`boundedMemo.ts` 只用于纯函数且调用方不得修改返回值。

---

### 玩法语境：蓝图配比与设备压力

当前生产保留分仓满速带与有限预算修正，不将多池相位的相位差或全部玩家的早期储电问题普遍化为无解。用户补充的基地核心储电与项目常量当前为 `100000 J`，另有至少 5% 和正电量约束；实际低谷仍需按不同功率、电池产能配比和交错投料核对，不能解释为全部布局绝不会熄机。

未来模型可区分地图共享设备压力、设备容量和配方/基建占用。用户提供的量级分别是武陵主基地约 **608**、副基地旧水坝约 **288**，参考案例包括：供电桩压力/容量为 1/1，中继器为 2/1，项目关注的热能池、分流／汇流与取货/存货口通常为 1/1。这些是后续区域模型研究的事实背景，**不是本轮已覆盖全部地区、构建出完整新设备预算公式的证明**。现阶段不擅自将固定 48 变成普适全局物理上限，也不为更深度玩家扩张无限组合搜索。

## 四、分享与存档

| 通道 | 实现 | 兼容约束 |
| --- | --- | --- |
| URL `?p=<Base52>` | `shareParams.ts` 位域编解码 | 字段顺序与 bit 宽度不可改，只能末尾追加可选字段 |
| DIGE 电网码 | `gridCode.ts`：`DIGE + 地区 + 功率 + 主 + 副 + 模式 + 载荷` | 人读头仅展示，**载荷权威**；头与载荷不一致按载荷载入并提示 |
| 本地存档 | `profileStorage.ts` + `profileParams.ts`，多槽位 + 内置预设 | 存档名旧格式有归一化映射；同型扩展元数据保留，普通读取不无故写回 |

`shareCodec/` 的现行分工（2026-12-05 拆分，`bitLayout.ts` 只剩 **59 行**协议面入口，`shareParams.ts` 的导入名不变）：
`shareBits`（位宽常量与 Base52）→ `shareFieldFactories`（三个字段构造器）→ `shareFieldTables`（字段表，只许末尾追加）；
`shareParamsType`（扁平参数形状）、`sharePreservation`（编码前保真准入）、`shareDraftState`（草稿附录）、
`shareOverrides`（主副燃料覆盖值展开）各自独立。依赖单向，未重新成环。
**改协议字段只改 `shareFieldTables`，且只往末尾追加。**

分享码在草稿附录之后按顺序追加自动相位（1 bit）、各池禁用准入口（4 × 1 bit）和发电方式（2 bit，0 未指定、1 震荡、2 高级、3 二进制）。旧码缺位按零处理。新分享链接、电网码和导出二维码携带当前模式生效的参数。导入时优先采用分享中的模式，未指定模式的旧码按高级参数和本地偏好判定。导入动作不覆盖本地发电方式偏好。

`phaseOffsetBranch4`、`inputRateLimitPerMin`、`excludeItemGateLimiter`、`autoPlanBasePools`、`multiFuelMode`、`factoryRegion` 是末尾追加的可选字段。`WIDE_CONFIG_FIELDS`、独立的 `poolNPreferUse`、`poolNLockFeedRate` 以及后续的草稿状态附录，同样遵守只追加位置、缺失则按原有语义回落。这是兼容旧链接的手段，但**不意味着所有新字段共享同一默认含义或完整原始数据保真合同**。未表达新意图时不追加草稿附录。

本地归一化保留可判定的数字字符串对应值，但不自行取整 / 夹幅现存有限数值，不因存储读写删除零台数草稿。同型更高根版本号原样保留其它扩展键；无效根 JSON 或完全不可判定的结构仍采用现有默认兜底，不宣称完整未来版本恢复能力。`preferUse` 不升级为锁定；设备原值与求解预算归一化仍是分离的两层。协议未携带的原始行 / 池 ID 及未知字段无法由分享码恢复，不能将本地保留误写成分享无损。详见[本轮任务书](dev-history/2026-12-01_v1.12.1.4_存档导入归一化与迁移方案.md)。

### 编码前保真准入（v1.12.1.5）

`shareParams.ts::findSharePreservationIssue()` 是维度有限、无 I/O 的纯函数，供 `encodeShareParams()` 在原位域展开之前调用。它核对前四个池 / 常驻行里实际投料或台数引用的燃料能否映射到既有编码槽，以及被引用覆盖的实际消费值能否由当前主副燃料通道保留。不能证明保真就直接返回 `null`，由原分享失败提示告知用户，不能静默转成 `ore` 或回落基础燃料。

主副燃料的覆盖展开和还原照旧。草稿 presence 已另由下一节附录实现。零投料、零台数草稿不会因为这一层校验被强制清除或阻断实际方案的分享。原始条目 ID、未知字段、四槽上限与未登记扩展字段仍分开说明。该层不改变解码、旧码准入、燃料下标、求解或运行时设备预算。

### 草稿状态附录（v1.12.1.6）

`shareParams.ts::DRAFT_STATE_FIELDS` 在原有所有字段、包括可选 `lockFeedRate` 尾部后，增加 **20 bits** 的可选草稿信息：两个根意图标记各 2 bits；前四个池槽与前四个常驻槽各一个草稿标记，每槽 2 bits。标志缺失仍按旧语义回落，不触发新的 presence 解释。

编码只在需要表示新增信息时追加：有真实可编码燃料且投料量为零的启用或停用池、台数为零的常驻草稿，以及显式 `oscPools: []`。不把缺失燃料或空槽提升为 `ore`，也不增加第五槽。旧字段布局、燃料索引、真实 Float64/设备宽值和显式锁定十分位保持不变；未表达新意图的历史 token 继续精确重编码。

新读取器才恢复新增草稿，完成后删除附录中间标记，不让它们进入业务 `CalcParams`。旧读取器只保留原有正值语义，不能称其支持新增草稿的往返。不承诺原始 id、未知键或整个 raw map 的任意无损传输；此前对无法保真的有效配置拒绝出码的检查仍然生效。

### 旧辅助降档器的预算

`solveWithPoolDowngrade()` 保留为旧辅助导出，未被生产 Worker 引入；其执行预算现在复用 `createSearchDeadline/readSearchBudget`、`POOL_ADJUST_ATTEMPT_LIMIT` 和 `POOL_ADJUST_BUDGET_MS`，默认初次加最多 17 步、共享总计 8 秒。外部合法的更早绝对截止点优先，重试不重置预算。首轮到期或非法截止点不会调用求解器；已发起的同步计算不承诺硬中断，但返回中的 `stopReason` 必须真实反映停止原因，包括无活动池的一次调用超过截止点的情形。正常 inactive 行为保持原有字段，这项保护不改变现行正常链预算，也不扩大搜索空间或承诺全局最优。源码中的 `POOL_DOWNGRADE_MAX_ATTEMPTS = 400` 只是为兼容旧导出而保留的历史名字；`normalizeDowngradeAttempts()` 仍会受 `POOL_ADJUST_ATTEMPT_LIMIT` 所约束，不能把它当成默认 400 次可继续调用的许可。详见 [pool-adjust-chain.md](pool-adjust-chain.md) 的补充边界。

### 自有参数码 ≠ 官方游戏蓝图

[Grid Code B](grid-code.md) 的 `DIGE` 头与 Base52 载荷用于本站参数恢复。布局 JSON / PNG（含分支图片打包）用于展示 **分流器＋汇流器的摆法**，供玩家参照铺设，**不是官方游戏可直接导入的蓝图文件**。不能在测试或交接中把“本项目导入可用”称为“游戏官方蓝图导入可用”；游戏原生格式不在本轮范围。

## 五、UI 结构

```text
main.tsx
 ├─ AppErrorBoundary            渲染崩溃兜底（fatal 整页 / recoverable 局部，见五之二）
 └─ App.tsx                     只负责编排与 JSX（417 行，五个 hook）
     ├─ hooks/useSolverState      求解结果 + worker 生命周期 + 超时 + 渐进首解
     ├─ hooks/useFeedModeState    发电方式 + 每模式缓存 + 「参数已修改」判定
     ├─ hooks/useProfiles         存档持久化 + 自动保存 + 导入导出
     ├─ hooks/useShareFlow        分享码 + 弹窗 + 复制 + 状态提示
     ├─ hooks/useCalculation      唯一计算入口 + 两条自动触发
     ├─ layout/Header.tsx         顶栏：地区/主题/语言/帮助/分享/GitHub
     │   ├─ useHeaderMenus        语言与「更多」菜单的开关、键盘、点外关闭、初始焦点
     │   ├─ headerA11y            菜单焦点走位与可见项筛选（纯 DOM 助手）
     │   ├─ LanguageMenu / MoreMenu
     │   └─ QqGroupEntry + useQqPopover   QQ 群入口与悬停气泡
     ├─ layout/Sidebar/           控制台
     │   ├─ TargetPowerField      目标发电量
     │   ├─ FuelConfigField       主/副燃料 + 混编模式 + 跨区提示
     │   ├─ BasePowerBuilder      常驻分层（手动行 + 自动补齐开关）
     │   ├─ OscillationPoolField  自定义震荡热能池（oscPools[]）
     │   ├─ InputSourceField      输入源
     │   ├─ OtherSettingsField    建设地区 / 准入口限速
     │   └─ AdvancedSettingsField 相位差（折叠）
     ├─ PoolAdjustNotice / PoolAdjustTrace  池预检调整链的结果提示与尝试轨迹
     ├─ solution/
     │   ├─ SudokuDecisionMatrix/ 3×3 九宫格 + 仪表盘 + 移动端弹层
     │   ├─ SolutionList/         方案选择 / 摘要 / 存档工具条 / 燃料 BOM / ChartSection
     │   ├─ BinaryStabilizer/     二进制稳流页：纯函数参数 + 流程图（不接求解器）
     │   ├─ SolutionChart/        周期 / 时间窗口图表（电量 / 功率 / 池功率 / 燃烧状态）
     │   │   ├─ chartSource      日志重采样　├─ chartDatasets / chartOptions  Chart.js 数据与配置
     │   │   └─ useChartViewport 缩放拖动与可视窗口　└─ chartSetup  注册与画布底色
     │   └─ SolutionDiagram/      流程图、池分带图、蓝图 PNG 导出
     │       ├─ diagramSummary / poolDiagramRows   表头读数与池折算（纯函数）
     │       ├─ OscillatingDiagramSection / PoolDiagramSection
     │       └─ useDiagramExport  四条导出路径与弹层状态
     ├─ overlays/                 加载 / 参数改动 / 分享状态 / 更新提示
     ├─ modals/                   公告 / 分享 / 导入 / 存档 / FAQ / 隐私 / 自定义燃料
     └─ ui/useDraggablePanel.ts   桌面/移动端共用的拖动、居中、越界钳制与可选位置记忆
```

### 五之一、状态与副作用分层（hooks）

入口组件曾经有 1066 行、32 个 `useState`，模式切换、存档、分享、求解四条链路的状态全搅在一起。现在按**依赖方向**拆成五个 hook，App 只做编排与 JSX（417 行）：

| hook | 管什么 | 依赖 |
| --- | --- | --- |
| `useSolverState` | 方案、决策盘、选中项、诊断、池调整摘要、加载与错误标志。调整链默认预算 8 秒，Worker 外层超时 10 秒。收到首解或明确无解后才记录对应输入 | 只读 `params` |
| `useFeedModeState` | 发电方式与持久化、每模式结果快照、输入快照与「参数已修改」 | 上者 + `params` |
| `useProfiles` | 本地存档编辑后 300ms 自动保存，换档或离开页面前立即保存待写入的修改。URL 会话需显式保存 | `params` + 激活回调 |
| `useShareFlow` | 分享码生成、弹窗、复制 / 系统分享、状态提示 | 只读参数与当前方案 |
| `useCalculation` | 唯一计算入口；模式切换与参数变更两条自动触发 | 上者若干 |

拆分原则与不可回退的口径写在 [App 拆 hook 方案](dev-history/2026-12-04_App拆hook_方案.md)。三条最容易出错的规则已抽成**纯函数**并单独测试（`src/utils/feedModeDecision.ts`）：

- `decideModeSwitch`：切过去能否复用旧结果（`restore` / `stale` / `empty`）；
- `resolveInitialFeedMode`：本地存储旧值（含已移除的 `ratio`）该回落成什么；
- `decideAutosave`：这次自动保存该 `write` / `skip-once` / `disabled`。

### 五之二、错误边界与可观测性

- `src/components/AppErrorBoundary.tsx` 包住整棵应用；`level="fatal"` 给整页兜底与刷新，`level="recoverable"` 只占一块并给「重试」重置子树。
- 兜底界面 `ErrorFallback` 在 `I18nProvider` 之外，**不依赖 i18n hook**，文案中英并排——越到兜底越不能依赖崩溃源。
- 所有 catch 分支统一走 `src/utils/reportError.ts` 的 `reportError(scope, error, context?)` / `reportWarning(...)`：控制台留痕 + 由宿主注入的上报函数（Sentry）写进 `extra`。
- 上报只带**可序列化短字段**（作用范围、组件栈前 400 字），不写用户参数全文。

### 五之三、二进制稳流页

`App.tsx` 在 `binary` 模式下渲染 `BinaryStabilizer`，直接调用 `evaluateUniformBinary`，不启动震荡求解 Worker。数据取本项目 [1.7.2 燃料表](../src/config/akedata.generated.json) 与 [游戏配置](../src/config/game.ts)。仓库满带每 2 秒一件，中容、高容武陵电池分别为 3200 W、6400 W，均燃烧 40 秒。基地自带 200 W，储电容量按 100000 J 计。

#### 功率与位串

- 按 [@c 的均匀二进制发电构造](https://kokobird28144.github.io/endfield-skydoc/zh/applications-of-some-theories)（Endfield Skydoc，CC BY-SA 4.0），目标总功率减去基地出力得到电池负载。设备端功率均为 5 W 的整数倍；`evaluateUniformBinary` 按燃料的满带功率 `P×T×0.5` 求出净满带 `G = 4PT/25` 的既约分数 `A/B`，位宽 `k = v2(A)`，只接受能精确命中的 5 W 目标档位：武陵低/中/高容每 5 W 一档，谷地低/中/高容每 55/105/55 W 一档，源矿每 5 W 一档但总功率仅 200–260 W。无法命中的目标返回 `not-constructible` 和最近档位；自定义燃料按实际整数功率/燃烧时长计算，周期仿真支持非 2 秒整倍燃烧时长。二进制模式下左栏只保留主燃料下拉（隐藏副燃料与多燃料模式），列出全部标准燃料和自定义燃料。
- 有效分流比例为 `24/25 × (x/2^k) × 1/3`。从低位到高位布线，可略去最低的连续零位。简图和格阵共用同一计算结果。格阵展示限流器及二进制段，末端 1/3 分流和池阵需要另行布置。4n 卡 1s 与半速示例仅供阅读，不纳入这里的周期。
- 界面均值按周期内实际消耗的电池总能量除以周期时长，再加基地出力。示例中容 5600 W 对应 x = 1080、有效位串 `111000010`，峰值同时点火需 2 台。

#### 稳态校验

1. `uniformBinaryCycle.ts` 以 25 格连续放行 24 件、空一格为输入。每件给累加器加 x，将二进制进位和每三次取一次合并为模数 `D = 3 × 2^k`，溢出一次点火一颗电池。
2. 约去 `h = gcd(D, x)` 后，步长 `x/h` 与模数 `m = D/h` 互质。每 25 格状态平移 `24 × x/h`，因此有 `g = gcd(24, m)` 条不同的初相轨道。每条只需检查一个代表，周期为 `25 × m/g` 格。走完 20 格预热后再积分一整周期，保留跨界燃烧。
3. 每格积分 `2 × (同时燃烧数 × 单池功率 − P)`，记录能量最大值与最小值之差。假定周期最高点满电，最低剩余量为 100000 J 减去极差。不同初相给出一段范围。负值表示储能缺口，低于 5000 J 时另提示项目的 5% 预留线。按所有初相最大同时燃烧数配置热能池，才能在该模型中避免等待。
4. [储电极差推导](https://kokobird28144.github.io/endfield-skydoc/zh/calculating-the-range-of-stored-energy) 的单池公式要求燃烧不重叠。串联时序偏差小于两个满带格位，折合小于 4 秒。按 `P ≥ (单颗能量 − 95000 J) / (40 s − 4 s)` 向上取整到 5 W，含基地的保守参考值为 1120 W 和 4675 W。原文的 770 W 与 4540 W 参照[示例模拟的电池负载口径](https://gist.github.com/jnk1698ReSetTime1/0c7f61d8143619a9af3ea6bc1ab2aa8a?permalink_comment_id=6054573#gistcomment-6054573) 单独保留。两种参考值都不能判断有重叠燃烧的高功率方案。

例如中容 1000 W 的稳态最低储电为 2400 至 4000 J。高容 41155 W 的最差初相需 117330 J，缺口为 17330 J。各路等时、限流后无阻塞、燃料到达即点火是模型前提。冷启动、不同带长、回流阻塞和物流优先级需要在游戏内验证。

运行 `pnpm exec tsx scripts/selftest-uniform-binary.mjs`，脚本从格阵反算分流比，再从第 n 次点火反推对应的输入格位，按点火和熄火事件独立积分。覆盖中容 4095 个和高容 8191 个可构造目标、共 229276 条初相轨道，并检查 0 至 65535 W 范围内其余整数输入会被拒绝。

### 图表周期 / 时间窗口

- `SolutionList/ChartSection.tsx` 持有当前会话的显示模式和时间窗口。六个时间窗口（10min / 30min / 2h / 12h / 1day / 7days）**只属于时间显示**：可见性由纯函数 `SolutionList/chartWindowControls.ts` 的 `showsTimeWindowChoices(mode)` 判定，周期档整张子表单不渲染，时间档整张出现。切到时间档时保留上次窗口选择与键盘激活。只作用于当前视图，不写分享码，也不新增 localStorage，不发起新计算。判定抽成纯函数是为了让 `react-dom/server` 的静态渲染测试能覆盖两条分支，不必给组件加假初始档位。
- 2026-12-15 修正：`51de17f`（时间档位常显）把该处的条件表达式删成裸 `{ ... }`，周期档因此也渲染六档时间窗口。现按[v1.12.1.1 周期与时间图表方案](dev-history/2026-11-29_v1.12.1.1_周期与时间图表方案.md)的原定稿恢复条件渲染，并补 `ChartSection.test.tsx` 静态渲染回归断言。
- `SolutionChart/index.tsx` 先按原来方式获取四类日志并重采样，再调用 **纯函数** `src/utils/chartWindow.ts`（没有新依赖、不依赖 React / DOM）。周期档覆盖 **-0.5P → 1.5P**；时间档覆盖 **0 → W**。
- 转换后，真实秒数 = `timeOffsetSeconds + 点下标 × secondsPerPoint`。缩放 / 拖动仍按点下标工作，周期窗口的负时间仅用于刻度、tooltip 和池曲线取样。`poolWattAt` 使用正模 `((t % cycle) + cycle) % cycle`，不再受 JS 负余数符号影响。
- 每个系列最多 **1000** 点，不把整个 7 天按周期实体复制。电量取桶内最低观察值，功率与池功率取离散样本均值，燃烧序列保留桶内有燃烧的信号。窗口是**稳态周期平铺 / 聚合近似**，不是逐时游戏回放；周期未知（P=0）与单点日志走保护回落，不虚构未知周期。
- 精确值开关仍读 `logSecondsPerPoint` 等现有字段。模式、窗口或周期变化时复位缩放；切换主题 / 精确值时保持当前选择。蓝图导出仍画单周期，本次没有改导出或协议。

- **不再采用取点拟合或额外均值概览**：用户否决后，原有选点拟合 `638d5eb` 已由 `8f4f5da` 完整撤销，整周期均值 `08a7b03` 也由 `d03f46c` 撤销；后续区间均值原型未提交并已丢弃。`SolutionChart` 直接使用上述窗口结果，不再有全周期常量替换、区间桶二次聚合，或按时间桶坐标过滤整数下标的二次选点。上述窗口自身的稳态聚合近似边界仍如实保留，不能冒称游戏逐时回放。

主题走 `useTheme.ts`（`dige_theme`，未手动覆盖时按 6:00–18:00 切白天）。切换主题后 Chart.js 必须强制重绘，只改 CSS class 不够。

- 时间窗口最末点也不能混入另一种瞬时口径：其功率/池功率取最后桶的均值、电量取最后桶低谷、燃烧取存在性。这样保留真实末端摘要，但不能把恰好落在某个脉冲的瞬时值冒充相邻聚合曲线的同口径值。周期模式的原拼接端点方式保留，详见[七天末端修复](dev-history/2026-12-01_七天窗口末端取样口径修复.md)。

## 六、i18n

- `zh` 是 source of truth；8 种语言（含 `id`）必须齐全。`src/i18n/locales.ts` 中**中英常驻**（中文是主受众、英文是兜底），日韩俄法德印尼六种按需 `import()`；`main.tsx` 在挂载前 `await ensureLocale(首屏语言)`，避免先英文后切换的闪烁。公告与 QA 语言包同样中英常驻、其余按需，弹窗打开时才拉取。
- 分包注意：`vite.config.ts` 的 `manualChunks` 对 `locales.{ja,ko,ru,fr,de,id}` 放行，否则会把按需语言重新合并回首屏。
- 只用 `scripts/i18n.ts`：`translate`（检查/增删）、`prune`、`changelog append`。
- 公告与更新日志在 `src/i18n/announcement/locales.*.json`，只往当前大版本小节追加条目。

## 七、测试

```bash
pnpm run i18n translate                                    # 8 语言、354 keys 同步
pnpm run typecheck && pnpm run lint
pnpm exec tsx scripts/selftest-matrix-7665.mjs             # 九宫格硬顶回归
pnpm exec tsx scripts/selftest-stage-matrix.mjs            # 9 组阶段 + 独立电池仿真
pnpm exec tsx scripts/selftest-gate-burst.mjs              # 准入口与池脉冲正反场景
pnpm exec tsx scripts/selftest-pool-adjust-chain.mjs       # 调整链与限幅 / 真实窗口
pnpm exec tsx --test src/components/ui/useDraggablePanel.test.ts src/utils/failureDiagnose.test.ts src/utils/candidateSignature.test.ts src/utils/chartWindow.test.ts src/utils/progressiveSearchBudget.test.ts src/utils/poolFeedSplit.test.ts src/utils/poolAdjustChain.test.ts src/utils/poolChartSegments.test.ts src/utils/poolPulseRegression.test.ts src/utils/poolOverSupplyRegression.test.ts
pnpm build
pnpm exec tsx scripts/selftest-pwa-cache.mjs # 构建完成后的 PWA 预缓存资源断言
```

**当前口径（2026-12-28 蓝图示意追加后）**：`.github/workflows/ci.yml` 注册 **45 个** `.test.ts` / `.test.tsx`（含 7 个组件渲染测试），并把 **16 个** `scripts/selftest-*.mjs` 全部纳入（15 个在构建前 + 构建后 `selftest-pwa-cache.mjs`）。本机实测：TS 回归 **326/326、0 fail（61 suites）**；求解快照 `204:1e98qqs` / `582:137jgzp` / `1228:1nkwxpe`；性能守卫 204 候选约 154 ms；Biome **293 files**；i18n 八语言 **426 keys** 同步；生产构建（入口 `index-rO-GV1YX.js`）与 PWA 资源断言通过。

上面命令块展示的是其中一部分代表性回归，不把它当作完整跑法；完整清单以 CI 与 `docs/dev-history/2026-12-05_模块合规化_任务书.md` 第三节为准。`selftest-pwa-cache.mjs` 是生产构建后的资源验收入口：检查 HTML 引用的实际入口 JS、真实计算 Worker、manifest 图标与全部燃料 WebP 是否各自存在，并确认它们落在生成的 `dist/sw.js` 预缓存清单内；它不证明离线安装、正式升级或分享行为。`src/main.tsx` 的 `initPWA()` 与 `src/pwa.ts` 的 `registration.update()` 注册链保持独立。

较早的功能实现阶段实测 **178/178（29 suites）、0 fail、0 skip/todo**；23 个 TS 文件包含新增草稿保真、旧辅助预算和无活动池截止边界，另有既有诊断分发用例扩展。实际日志：[21文件与lint](../../.tmp-recovery/upstream-review/v1.12.1.6-lint-and-all-typescript.log)、[脚本与构建产物](../../.tmp-recovery/upstream-review/v1.12.1.6-scripts-and-build.log)。这些自动检查不替代浏览器实际链接、旧客户端或游戏内电气行为验证。

较早阶段记录的 `178/178（29 suites）`、`179/179（21 files）`、`243/243` 均为各自轮次的历史合计，已被上面的 264/264 取代，不并列当作当前结果。这些自动检查不替代浏览器实际链接、旧客户端或游戏内电气行为验证。

### PWA 与真实生命周期边界

现有的 manifest、实际 Service Worker 注册与 `registration.update()` 提供了网页可安装、缓存与更新的基础。生产 build 后自测只覆盖实际应进入预缓存的入口 JS、计算 Worker、manifest、图标和燃料 WebP 文件，不能据此宣称各类安装、首次离线打开、缓存升级和后台恢复已完成真实生命周期验收。

完整 PWA 生命周期独立登记为 **`v1.12.3 待办`**，未获本模块开发授权，也不在本轮预定义修改注册链。现在保留现有本地 Worker 求解与 Service Worker 资源支持的区别；需要真实安装入口、离线重开、新缓存接管与重载、设备后台恢复，以及合适的事件通道，不能用 `devOptions.enabled=false` 的开发环境或虚构 DOM 结果代替。专项约束与证据标准见 [v1.12.3 PWA 生命周期待办](dev-history/2026-12-01_v1.12.3_PWA生命周期_待办.md)。

`devOptions.enabled=false`，因此宿主 `3001 → 容器 5173` 的 Docker 开发环境只用于普通网页行为验收，不能据此把正式离线能力写成已完成。自动检查优先由代理执行，其余可由代理驱动的真实浏览器场景优先自动检查，再按真机、线上、原生输入和游戏内证据的单独特定环境补充核验；复制、导入、系统分享及失败提示留到用户指定的 `1.12.1.n` fork/main 和 Cloudflare 环境统一验收。[验证日志](../../.tmp-recovery/upstream-review/v1.12.1.5-docker-pwa-validation-final-utf8.log)。

改分享码、燃料顺序、池行为或调整链，必须同步相应断言并将新自测挂入 CI，不能只写文件不执行。

开发文档的日期、四位版本与验收登记见 [版本规则](dev-history/VERSIONING.md)；调整链语义见[专章](pool-adjust-chain.md)。

## 八、已知坑

1. `SEARCH_MAX_WASTE`（1200）≠ 分享锁值 `maxWaste`（1000），别为「对齐」去改 bit 语义。
2. `solve()` 返回 `SudokuDecisionMatrix`，不是数组；旁路调用要读 `.solutions` / `.matrix`。
3. 矩阵格与 `solutions[]` 靠**对象引用**对应；Worker 结构化克隆后不能再深拷贝一次。
4. 双轨是串行跑两次管线，不是并行；别在 4 路全枚举上再加一层无剪枝搜索（会 OOM）。
5. 蓝图导出打印的是分享锁值，真实浪费看 `solution.waste`。
6. 高功率燃料（如高容武陵 6400W）会让「目标落在两台之间」时只能出硬顶解，这是物理限制。
7. **启用自定义震荡热能池时，点「计算」后方案会连续变几次**（2026-12-05 定位，用户确认为池相关）：
   池预检把候选剔光后会进入调整链，每轮都重新求解并上屏，最多 18 轮；`first_result` 与
   `search_complete` 之间还会因受限增量重建矩阵而换掉同一格位里的候选。关闭自定义震荡池后不可感知，
   这是现行行为而非重复计算或随机。若日后要改，两条最小路径：首次展示后锁定格位，或首解只收遮罩、完成才上屏。
8. 删掉或移动一个被 import 的文件后，长跑的 dev server 会整站白屏且不显示错误遮罩——Vite 的旧解析缓存
   仍指向已删路径，`typecheck` / Biome / 回归 / `build` 都照不出来。处置见 [handover 已知坑 11](handover.md)。
9. **分流树固定「先三分、后二分」只是布线约定，不是物理约束**（2026-12-10 调查）：
   - `splitPathOfDenominator()` 与 `buildBranchBlueprint(threeWay, twoWay)` 都按「三分在前、二分在后」排列；
   - 但支路的定义是**每级取第 0 路**，拿到的物品序号恒为 `0, D, 2D…`（`D = ∏ways`），
     乘积与顺序无关；仿真侧的 `splitProduct` / `branchGatePeriodSlots` / `branchMaxInterval`
     全部只用乘积，**没有任何一处读级序**；设备成本只依赖 `(a, b)` 计数，而 2、3 是唯一质因子、分解唯一；
   - 实测 D=72 的四种级序（`33222` / `22233` / `23232` / `32322`）在 n=5 与 n=2 下，
     到达序列、周期、最大间隔**完全相同**；
   - 定这个顺序的理由是**图好看**：三分器要同时用上、下两路汇流且需要 2 个存货口，靠输入侧放能让
     回收集合带更短更整齐；二分器只有上路，放后面只需一行。
   - 因此若为避让地形要改成先二分后三分，**只需改蓝图渲染，仿真无需改动**；
     只有当引入「多支路共享一棵树」的拓扑时，级序才会真正影响各叶子的相位。

## 九、模块拆分记录（2026-12-05）

六个超长文件按职责拆分，每项都走「定显式上下文 → 搬函数体 → 原模块留一行委托 → 全量验证」。
行数为 Node 按换行计的总行；**调用点与导出名一律未变**，求解快照指纹逐字一致。

| 文件 | 前 → 后 | 拆出的模块 |
| --- | --- | --- |
| `solution/SolutionDiagram/index.tsx` | 983 → 260 | `diagramTypes` / `diagramSummary` / `poolDiagramRows` / `exportNaming` / `exportLabels` / `useDiagramExport` / `OscillatingDiagramSection` / `PoolDiagramSection` |
| `solution/SolutionChart`（目录入口） | 854 → 217 | `chartSetup` / `chartSource` / `chartDatasets` / `chartOptions` / `useChartViewport` |
| `utils/poolBatteryPrecheck.ts` | 698 → 50 | `poolPrecheckNeed` / `poolPrecheckFilter` / `poolUsage` / `poolDowngrade`（入口改为纯再导出；依赖单向 `need ← filter ← downgrade`、`usage ← downgrade`） |
| `layout/Header.tsx` | 697 → 234 | `headerA11y` / `headerStyles` / `useHeaderMenus` / `LanguageMenu` / `MoreMenu` / `QqGroupEntry` + `useQqPopover` |
| `utils/endfieldBlueprint/drawCompleteExport.ts` | 685 → 369 | `completeExportLabels` / `completeExportLayout` / `completeExportQr`（绘制段与拆分前逐行一致，只有两处改名） |
| `utils/shareCodec/bitLayout.ts` | 955 → 59 | `shareBits` / `shareFieldFactories` / `shareFieldTables` / `shareParamsType` / `sharePreservation` / `shareDraftState` / `shareOverrides` |

至此**游戏 1.7 口径的开发到此为止**（2026-12-05 用户确认）。后续只做缺陷修复与其它语言用户提的 issue；
新功能与结构再调整另开会话重新立项。已知未做：完整 PWA 生命周期（`v1.12.3 待办`）、
ZIP 导出里写死英文的 `Branch N`、电网码人读头与内置存档预设名仍是中文。

步骤 2 · searchSolutionPhase 调用 inspectSolutionPhase，要求产品成功且启动和稳态均通过。双路 24/24、10000 W 专项通过，33 组中 (9,0) 稳态余量 16.6→67.8 kJ，(9,9) 冷启动失败不推荐。

步骤 4 · App 在非脏且空闲时提供 applyPhases，经 SolutionList 到 PhaseTrial。只覆盖被选方案各路，calculate 统一记录新输入、投影模式再调用 runCalculation。类型通过，点击行为待手测。

P1-04 7665 W 自动候选总数 266，复核全部系统支路方案储电最低值与两阶段准入，62 个零相位失败。失败与预算测试通过，类型重查通过。P1-03 新计算、切缓存、卸载清理旧 worker，异常校验归属。
