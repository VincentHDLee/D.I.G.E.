/**
 * 自定义震荡池对方案的二次仿真（一句话定位：**常驻方案要不要被池的脉冲供电改写，由这里决定**）。
 *
 * 为什么单独拆：池余量是**脉冲供电**，靠平均功率判断会不会停机是不准的。
 * 没有池的纯常驻方案允许超出冗余上限去覆盖硬顶档位；一旦有池参与，
 * 就必须按真实电池约束复查，超窗的方案直接作废。
 *
 * 按显式宿主接口改写：原来靠 `this.xxx` 读七个成员，现在写在接口里。
 */

import type { SolutionResult } from "../../types/calc";
import type { Fuel } from "../constants";
import type {
  SimulateCycleResult,
  SimulateCycleSuccess,
} from "../simulation/powerCycleSimulator";

export interface PoolSimulationHost {
  /** 冗余上限（W） */
  maxWaste: number;
  /** 用户填写的目标功率（不是扣掉池之后的缺口） */
  originalTargetPower: number;
  /** 池满速带的恒定功率（W） */
  poolBandWatt: number;
  /** 池的震荡支路（为空表示只有满速带或没有池） */
  poolBranches: unknown[];
  /** 池实际投料拆分记录 */
  poolFeedSplit: SolutionResult["poolFeedSplit"];
  primaryFuel: Fuel;
  simulate: (
    baseConfig: { totalPower: number },
    branchConfigs: unknown[],
    fuel: Fuel,
  ) => SimulateCycleResult;
}

/**
 * 把池的影响并入方案。
 *
 * 三种情况（与拆分前一致）：
 * 1. 没有任何池 → 原样返回，**不能**按 maxWaste 二次过滤（纯常驻允许覆盖硬顶档位）；
 * 2. 只有满速带 → 恒定供给并入均值，再按真实均值复查冗余；
 *    若池本身已超窗（未钳制的 rated 功率 ≥ 目标 + 上限），标记 `poolOverSupply` 后放行——
 *    物理上成立，只是配置不优，不能混进"无解"；
 * 3. 有震荡支路 → 跑一次真实仿真，失败或超窗则作废，否则用仿真结果覆盖方案指标。
 */
export function applyPoolSimulation(
  host: PoolSimulationHost,
  out: SolutionResult,
  baseTotalPower: number,
): SolutionResult | null {
  if (host.poolFeedSplit && host.poolFeedSplit.length > 0) {
    out.poolFeedSplit = host.poolFeedSplit;
  }
  // 未启用任何自定义池：原样返回，不能再按 maxWaste 二次过滤
  // （纯常驻方案允许超出 maxWaste 去覆盖硬顶档位，例如 matrix-7665 的 9800W 格）
  if (host.poolBranches.length === 0 && host.poolBandWatt === 0) return out;

  const wasteCap = host.maxWaste;
  if (host.poolBranches.length === 0) {
    // 只有满速带：恒定供给，直接并入均值，并按真实均值复查浪费上限
    out.avgPower += host.poolBandWatt;
    out.powerLog = out.powerLog.map((w) => w + host.poolBandWatt);
    out.precisePowerLog = out.precisePowerLog.map((w) => w + host.poolBandWatt);
    out.waste = out.avgPower - host.originalTargetPower;
    if (out.waste > wasteCap + 0.5) {
      // 方案 B：池满速带本身（未钳制的 rated 功率）就 ≥ 目标 + 冗余上限时，
      // 任何常驻组合都压不进窗口。恒定供给、电池不掉，物理上成立：
      // 放出来并标记「配置不优」，不混进通用无解。其它超限候选照常过滤。
      const target = host.originalTargetPower;
      if (target > 0 && host.poolBandWatt >= target + wasteCap) {
        out.poolOverSupply = {
          peakW: out.avgPower,
          targetW: target,
          overPercent: Math.round((out.waste / target) * 1000) / 10,
        };
        return out;
      }
      return null;
    }
    return out;
  }

  const sim = host.simulate(
    { totalPower: baseTotalPower },
    [],
    host.primaryFuel,
  );
  if (!sim.success) return null;
  const success = sim as SimulateCycleSuccess;
  // 池功率可能大于目标缺口：按真实均值复查浪费上限
  if (success.waste > wasteCap + 0.5) return null;
  out.avgPower = success.avgPower;
  out.waste = success.waste;
  out.variance = success.variance;
  out.period = success.period;
  out.minBattery = success.minBattery;
  out.minBatteryPercent = success.minBatteryPercent;
  out.batteryLog = success.batteryLog;
  out.powerLog = success.powerLog;
  out.burnStateLog = success.burnStateLog;
  out.preciseBatteryLog = success.preciseBatteryLog;
  out.precisePowerLog = success.precisePowerLog;
  out.logSecondsPerPoint = success.logSecondsPerPoint;
  out.preciseBurnStateLog = success.preciseBurnStateLog;
  return out;
}
