/**
 * 自定义震荡热能池的蓄电预检 —— 公共入口（一句话定位：把「预检怎么算」「算完怎么筛、怎么报」
 * 「无解时怎么降档」三件事的实现分开放之后，仍然只从这一个文件对外导出，调用点零改动）。
 *
 * 池的零头支路是间歇供电，熄火段只能靠蓄电池兜底；公式与例算见 `poolPrecheckNeed`。
 * 整体 fail-open：任何异常都不丢解。
 *
 * 拆分后的四块（2026-12-05）：
 *  ① `poolPrecheckNeed`：需求计算——remW / tOff / wNeed、池进料周期、是否真的进了仿真、最低电量估算
 *  ② `poolPrecheckFilter`：报告组装——筛候选 + `PoolPrecheckReport` + worker 入口
 *  ③ `poolUsage`：结果挂载——申请/实际/未用与调度链字段写回方案与格子
 *  ④ `poolDowngrade`：调整链入口——旧辅助降档器的有限重试循环
 *
 * 依赖方向单向：`need` ← `filter` ← `downgrade`，`usage` ← `downgrade`。
 * 四者互不 import，**不要**再为「一个常量」重新互相 import——历史上这里成过环，
 * `poolAdjustLimits.ts` 就是为断开它而单独存在的。
 */

export type {
  PoolDowngradeResult,
  PoolDowngradeSolveOutput,
} from "./poolDowngrade";
export {
  POOL_DOWNGRADE_MAX_ATTEMPTS,
  POOL_DOWNGRADE_STEP,
  solveWithPoolDowngrade,
  stepDownPoolRate,
} from "./poolDowngrade";
export type { PoolPrecheckReport } from "./poolPrecheckFilter";
export {
  filterByPoolBattery,
  solveWithPoolPrecheck,
} from "./poolPrecheckFilter";
export type { PoolBatteryNeed, PoolSimShape } from "./poolPrecheckNeed";
export {
  computePoolBatteryNeed,
  computePoolFeedCycles,
  isPoolBranchSimulated,
  POOL_SURPLUS_MARGIN_W,
  poolEstimatedFloorPercent,
  poolSurplusHintWatt,
} from "./poolPrecheckNeed";
export type {
  ActivePool,
  PoolAdjustAttachment,
  PoolUsage,
  PoolUsageEntry,
  PoolUsageReason,
} from "./poolUsage";
export { attachPoolAdjust, buildPoolUsage } from "./poolUsage";
