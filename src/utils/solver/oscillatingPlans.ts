/**
 * 单燃料震荡方案枚举（一句话定位：**"主燃料单独震荡能凑出哪些支路组合"独立成函数**）。
 *
 * 按显式宿主接口改写：原来靠 `this.xxx` 隐式读十三个成员（含两个方法），
 * 现在依赖全部写在接口里；函数本身不持有状态，仿真与组合枚举由宿主注入。
 */

import type { FactoryRegion } from "../../types/calc";
import { buildBranchBlueprint } from "../blueprint/branchBlueprint";
import type { Fuel } from "../constants";
import {
  type BranchLimiterPlan,
  buildBranchLimiterOptions,
} from "../inputRate";
import { isFuelLimiterSupported } from "../regionLimiter";
import {
  MAX_BRANCH_INTERVAL,
  type SimulateCycleResult,
} from "../simulation/powerCycleSimulator";
import type { OscillatingSolutionInput } from "../simulation/solutionOutput";

/** 每条支路的组合池上限：支路数越多，单条可选的分母越少（控制组合爆炸） */
const BRANCH_POOL_BY_R: Record<number, number> = {
  1: 48,
  2: 36,
  3: 20,
  4: 12,
};

export interface OscillatingPlansHost {
  targetPower: number;
  maxWaste: number;
  maxBranches: number;
  excludeItemGateLimiter: boolean;
  factoryRegion: FactoryRegion;
  inputSource: { id: string };
  validDenominators: number[];
  /** 单个方案的设备预算（超过即不可落地） */
  deviceBudget: number;
  branchPhaseOffsets: number[];
  excludeBelt: boolean;
  isZeroInputRate: () => boolean;
  simulate: (
    baseConfig: { totalPower: number },
    branchConfigs: unknown[],
    fuel: Fuel,
  ) => SimulateCycleResult;
  combinations: (values: number[], length: number) => number[][];
}

/**
 * 枚举"单燃料 + 多条震荡支路"的候选方案。
 *
 * 流程与拆分前一致：
 * 1. 输入速率为 0 或目标已被常驻覆盖时直接返回空；
 * 2. 按功率窗口、间隔上限与设备预算裁剪支路候选，按设备成本 → 硬件成本 → 功率排序；
 * 3. 对支路数 1..maxBranches 做可重复组合，先按理论功率筛掉不在窗口内的，
 *    再交给仿真实算，只有仿真成功且冗余落在窗口内才收进结果。
 */
export function calculateOscillatingPlans(
  host: OscillatingPlansHost,
  fuel: Fuel,
  baseConfig: { totalPower: number },
  isPrimary: boolean,
): OscillatingSolutionInput[] {
  if (host.isZeroInputRate()) {
    return [];
  }
  const gap = host.targetPower - baseConfig.totalPower;
  if (gap <= 0) {
    return [];
  }

  const solutions: OscillatingSolutionInput[] = [];
  // true=忽略限速（满速）；false=枚举准入口限速
  // 地区规则：谷地不可对武陵电池使用准入口限速
  const effectiveExcludeLimiter =
    host.excludeItemGateLimiter ||
    !isFuelLimiterSupported(fuel.id, host.factoryRegion);
  const allBranchOptions: BranchLimiterPlan[] = buildBranchLimiterOptions(
    fuel,
    host.inputSource.id,
    host.validDenominators,
    effectiveExcludeLimiter,
  );
  // 剪枝：单支功率不超过 gap+容差；按硬件成本优先保留，避免组合爆炸
  const maxSinglePower = gap + host.maxWaste + 10;
  const pruned = allBranchOptions
    .filter(
      (option) =>
        option.power > 0 &&
        option.power <= maxSinglePower &&
        Number.isFinite(option.branchInterval) &&
        option.branchInterval > 0 &&
        option.branchInterval <= MAX_BRANCH_INTERVAL &&
        option.deviceCost <= host.deviceBudget,
    )
    .sort((left, right) => {
      if (left.deviceCost !== right.deviceCost) {
        return left.deviceCost - right.deviceCost;
      }
      if (left.hardwareCost !== right.hardwareCost) {
        return left.hardwareCost - right.hardwareCost;
      }
      return left.power - right.power;
    });

  if (pruned.length === 0) {
    return solutions;
  }

  for (let r = 1; r <= host.maxBranches; r += 1) {
    const poolSize = BRANCH_POOL_BY_R[r] ?? 12;
    const branchOptions =
      pruned.length > poolSize ? pruned.slice(0, poolSize) : pruned;
    const optionIndexList = branchOptions.map((_, index) => index);
    const combinations = host.combinations(optionIndexList, r);

    for (const comboIdx of combinations) {
      const combo = comboIdx.map((index) => branchOptions[index]);
      const theoryPower = combo.reduce((sum, opt) => sum + opt.power, 0);
      const theoryTotal = baseConfig.totalPower + theoryPower;
      const theoryWaste = theoryTotal - host.targetPower;
      if (theoryWaste < 0 || theoryWaste > host.maxWaste + 10) {
        continue;
      }
      const branchConfigs = combo.map((opt, index) => ({
        denominator: opt.denominator,
        localDenominator: opt.localDenominator,
        branchInterval: opt.branchInterval,
        maxBranchInterval: opt.maxBranchInterval,
        phaseOffsetCells: host.branchPhaseOffsets[index] ?? 0,
        power: opt.power,
        limiterSpeed: opt.limiterSpeed,
        requiresLimiter: opt.requiresLimiter,
        splitterCount: opt.splitterCount,
        fuelId: fuel.id,
        fuel,
        complexity: {
          total: opt.splitterCount.total,
          twoWay: opt.splitterCount.split2,
          threeWay: opt.splitterCount.split3,
        },
      }));

      const result = host.simulate(baseConfig, branchConfigs, fuel);

      if (
        result.success &&
        result.waste != null &&
        result.waste >= 0 &&
        result.waste <= host.maxWaste
      ) {
        const totalSplitters = combo.reduce(
          (sum, opt) => sum + opt.splitterCount.total,
          0,
        );

        solutions.push({
          fuel,
          isPrimary,
          isMixed: false,
          branches: branchConfigs.map((branchConfig, index) => ({
            denominator: branchConfig.denominator,
            phaseOffsetCells:
              result.phaseCells?.[index] ?? branchConfig.phaseOffsetCells,
            power: branchConfig.power,
            limiterSpeed: branchConfig.limiterSpeed,
            requiresLimiter: branchConfig.requiresLimiter,
            localDenominator: branchConfig.localDenominator,
            branchInterval: branchConfig.branchInterval,
            splitterCount: branchConfig.splitterCount,
            fuelId: branchConfig.fuelId ?? fuel.id,
            fuel: branchConfig.fuel ?? fuel,
            complexity: branchConfig.complexity,
            blueprint: buildBranchBlueprint(
              branchConfig.complexity.threeWay,
              branchConfig.complexity.twoWay,
              host.excludeBelt,
            ),
          })),
          branchCount: combo.length,
          totalSplitters,
          autoPhaseReport: result.autoPhaseReport,
          period: result.period ?? 0,
          avgPower: result.avgPower ?? 0,
          waste: result.waste ?? 0,
          variance: result.variance ?? 0,
          minBattery: result.minBattery ?? 0,
          minBatteryPercent: result.minBatteryPercent ?? 0,
          batteryLog: result.batteryLog ?? [],
          powerLog: result.powerLog ?? [],
          burnStateLog: result.burnStateLog ?? [],
          preciseBatteryLog: result.preciseBatteryLog ?? [],
          precisePowerLog: result.precisePowerLog ?? [],
          logSecondsPerPoint: result.logSecondsPerPoint,
          preciseBurnStateLog: result.preciseBurnStateLog ?? [],
        });
      }
    }
  }

  return solutions;
}
