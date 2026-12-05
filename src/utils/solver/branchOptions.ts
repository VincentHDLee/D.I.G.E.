/**
 * 支路候选的裁剪与转换（一句话定位：**"哪些支路值得试、选中后长什么样"从求解器状态里独立出来**）。
 *
 * 按显式上下文改写：以前这些方法靠 `this.xxx` 隐式读七个字段，
 * 现在改成参数传进来——调用方一眼能看出依赖什么，也便于单独测。
 */

import { GAME_CONFIG } from "../../config/game";
import type { FactoryRegion } from "../../types/calc";
import type { Fuel } from "../constants";
import {
  type BranchLimiterPlan,
  buildBranchLimiterOptions,
} from "../inputRate";
import { isFuelLimiterSupported } from "../regionLimiter";

/** 单支路间隔上限（秒）：与游戏配置同源，不能在本地另写一个常量 */
const MAX_BRANCH_INTERVAL_SECONDS = GAME_CONFIG.solver.maxBranchInterval;

/** 输入源速率为 0 / 无穷 → 只有基地供电，不构造震荡支路 */
export function isZeroInputRate(inputInterval: number): boolean {
  return (
    inputInterval === Infinity ||
    inputInterval <= 0 ||
    !Number.isFinite(inputInterval)
  );
}

export interface BranchOptionsContext {
  /** 前端「排除物品准入口」开关 */
  excludeItemGateLimiter: boolean;
  factoryRegion: FactoryRegion;
  /** 输入源 id，决定母带速率与分流结构 */
  inputSourceId: string;
  /** 合法分母集合（2^a·3^b 表），由求解器预先算好 */
  validDenominators: number[];
  /** 冗余上限（W） */
  maxWaste: number;
}

/**
 * 按功率窗口与间隔上限裁剪支路候选，再按「硬件成本优先、功率次之」排序取前 K 个。
 *
 * 排序口径与拆分前一致：成本低者优先，成本相同再看功率。
 */
export function getPrunedBranchOptions(
  ctx: BranchOptionsContext,
  fuel: Fuel,
  gap: number,
  K: number,
): BranchLimiterPlan[] {
  const effectiveExcludeLimiter =
    ctx.excludeItemGateLimiter ||
    !isFuelLimiterSupported(fuel.id, ctx.factoryRegion);
  const allBranchOptions: BranchLimiterPlan[] = buildBranchLimiterOptions(
    fuel,
    ctx.inputSourceId,
    ctx.validDenominators,
    effectiveExcludeLimiter,
  );
  const maxSinglePower = gap + ctx.maxWaste + 10;
  const pruned = allBranchOptions
    .filter(
      (option) =>
        option.power > 0 &&
        option.power <= maxSinglePower &&
        Number.isFinite(option.branchInterval) &&
        option.branchInterval > 0 &&
        option.branchInterval <= MAX_BRANCH_INTERVAL_SECONDS,
    )
    .sort((left, right) => {
      if (left.hardwareCost !== right.hardwareCost) {
        return left.hardwareCost - right.hardwareCost;
      }
      return left.power - right.power;
    });
  return pruned.length > K ? pruned.slice(0, K) : pruned;
}

/** 把限速器方案转成仿真内核认识的支路配置 */
export function optToBranchConfig(
  ctx: { branchPhaseOffsets: number[] },
  opt: BranchLimiterPlan,
  index: number,
  fuel: Fuel,
) {
  return {
    denominator: opt.denominator,
    localDenominator: opt.localDenominator,
    branchInterval: opt.branchInterval,
    maxBranchInterval: opt.maxBranchInterval,
    phaseOffsetCells: ctx.branchPhaseOffsets[index] ?? 0,
    power: opt.power,
    limiterSpeed: opt.limiterSpeed,
    requiresLimiter: opt.requiresLimiter,
    splitterCount: opt.splitterCount,
    description: opt.description,
    fuelId: fuel.id,
    fuel,
    complexity: {
      total: opt.splitterCount.total,
      twoWay: opt.splitterCount.split2,
      threeWay: opt.splitterCount.split3,
    },
  };
}
