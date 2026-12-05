/**
 * 调整链与搜索预算共享的数值上限（一句话定位：**几个"预算数字"独立成模块，避免为了一个常量互相 import**）。
 *
 * 为什么单独存在：`POOL_ADJUST_*` 原本定义在 `poolAdjustChain` 里，
 * 而 `progressiveSearchBudget` 与 `poolBatteryPrecheck` 又都要用它——
 * 于是三个文件互相依赖成环。把纯数值抽出来后，依赖方向变成单向。
 */

import { SOLVE_TIMEOUT_MS } from "./solveTimeout";

/** 放宽冗余上限的绝对档位（W） */
export const MAX_WASTE_RELAX_TIERS_W: readonly number[] = [2000, 3000];

/**
 * 整条链默认预算（ms）。取 App 侧 SOLVE_TIMEOUT_MS 的 80%，
 * 保证链先于 App terminate worker 停下并把 timedOut 带回去。
 */
export const POOL_ADJUST_BUDGET_MS = Math.floor(SOLVE_TIMEOUT_MS * 0.8);

/** 单轮降速/升速的最大步数 */
export const MAX_RATE_STEPS = 15;

/** 首轮 + 原调整步数的共享上限；扩展不能另开一份计数预算。 */
export const POOL_ADJUST_ATTEMPT_LIMIT =
  MAX_WASTE_RELAX_TIERS_W.length + MAX_RATE_STEPS + 1;
