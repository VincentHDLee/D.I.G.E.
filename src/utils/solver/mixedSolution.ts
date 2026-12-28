/**
 * 混合燃料方案的输出组装（一句话定位：**把"多条支路 + 一次仿真结果"拼成候选方案**）。
 *
 * 按显式宿主接口改写：以前只读 `this.excludeBelt` 一个字段，
 * 现在把它写进接口，函数本身不碰求解器任何状态。
 */

import { buildBranchBlueprint } from "../blueprint/branchBlueprint";
import type { Fuel } from "../constants";
import type { SimulateCycleSuccess } from "../simulation/powerCycleSimulator";
import type { OscillatingSolutionInput } from "../simulation/solutionOutput";

/** 单条支路的配置形状（与求解器内部的 BranchLimiterPlan 一致） */
export interface MixedBranchConfig {
  denominator: number;
  phaseOffsetCells?: number;
  power?: number;
  limiterSpeed?: number | null;
  requiresLimiter?: boolean;
  localDenominator?: number;
  branchInterval?: number;
  splitterCount?: { split2: number; split3: number; total: number };
  description?: string;
  fuelId?: string;
  fuel?: Fuel;
  complexity?: { total: number; twoWay: number; threeWay: number };
}

export interface MixedSolutionHost {
  /** 是否用传送带（影响蓝图零件的连线类型） */
  excludeBelt: boolean;
}

/**
 * 组装混合燃料方案：默认取主燃料作为方案燃料，逐条支路生成蓝图，
 * 再把仿真结果（周期、功率、冗余、方差、电量日志）原样带出。
 */
export function buildMixedSolutionOutput(
  host: MixedSolutionHost,
  branchConfigs: MixedBranchConfig[],
  result: SimulateCycleSuccess,
  primaryFuel: Fuel,
): OscillatingSolutionInput {
  const totalSplitters = branchConfigs.reduce(
    (sum, branch) => sum + (branch.splitterCount?.total ?? 0),
    0,
  );

  return {
    fuel: primaryFuel,
    isPrimary: true,
    isMixed: true,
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
      description: branchConfig.description,
      fuelId: branchConfig.fuelId ?? branchConfig.fuel?.id ?? primaryFuel.id,
      fuel: branchConfig.fuel,
      complexity: branchConfig.complexity,
      blueprint: buildBranchBlueprint(
        branchConfig.complexity?.threeWay ?? 0,
        branchConfig.complexity?.twoWay ?? 0,
        host.excludeBelt,
      ),
    })),
    branchCount: branchConfigs.length,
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
  };
}
