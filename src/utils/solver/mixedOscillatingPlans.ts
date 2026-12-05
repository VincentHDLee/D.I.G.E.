/**
 * 混合燃料震荡方案枚举（一句话定位：**"主燃料与副燃料怎么搭配成多条支路"独立成函数**）。
 *
 * 按显式宿主接口改写：原来靠 `this.xxx` 读十个成员（含四个方法），
 * 现在依赖全部写在接口上；函数本身无状态，仿真与裁剪由宿主注入。
 *
 * 仿真预算是这块的核心约束：**2/3/4 支路共用同一个 300 次上限**，
 * 预算耗尽就停手——否则四支路的组合数会把搜索直接拖死。
 */

import type { Fuel } from "../constants";
import type { BranchLimiterPlan } from "../inputRate";
import type { SimulateCycleResult } from "../simulation/powerCycleSimulator";
import type { OscillatingSolutionInput } from "../simulation/solutionOutput";
import type { MixedBranchConfig } from "./mixedSolution";

/** 单轮混合枚举允许的仿真次数上限（各支路阶数共享） */
const MAX_SIM_CALLS = 300;

export interface MixedOscillatingPlansHost {
  targetPower: number;
  maxWaste: number;
  maxBranches: number;
  primaryFuel: Fuel;
  secondaryFuel: Fuel | null;
  isZeroInputRate: () => boolean;
  getPrunedBranchOptions: (
    fuel: Fuel,
    gap: number,
    limit: number,
  ) => BranchLimiterPlan[];
  optToBranchConfig: (
    opt: BranchLimiterPlan,
    index: number,
    fuel: Fuel,
  ) => MixedBranchConfig;
  simulate: (
    baseConfig: { totalPower: number },
    branchConfigs: MixedBranchConfig[],
    fuel: Fuel,
  ) => SimulateCycleResult;
  buildMixedSolutionOutput: (
    branchConfigs: MixedBranchConfig[],
    result: { period?: number; waste?: number },
    primaryFuel: Fuel,
  ) => OscillatingSolutionInput;
}

/**
 * 枚举"主 + 副燃料"混合方案：2 支路（1:1）、3 支路（2:1 / 1:2）、4 支路（3:1 / 2:2 / 1:3）。
 *
 * 口径与拆分前一致：
 * 1. 无副燃料、输入速率为 0、目标已被常驻覆盖时直接返回空；
 * 2. 先按理论功率筛掉超出冗余窗口的组合，再做真仿真；
 * 3. 支路数越多，单燃料候选池越小（Top-24 → 16 → 12），并共享 300 次仿真预算。
 */
export function calculateMixedOscillatingPlans(
  host: MixedOscillatingPlansHost,
  baseConfig: { totalPower: number },
): OscillatingSolutionInput[] {
  if (host.isZeroInputRate()) return [];
  if (!host.secondaryFuel) return [];
  const gap = host.targetPower - baseConfig.totalPower;
  if (gap <= 0) return [];

  const primary = host.primaryFuel;
  const secondary = host.secondaryFuel;
  const solutions: OscillatingSolutionInput[] = [];
  let simCount = 0;

  const tryCombo = (opts: BranchLimiterPlan[], fuels: Fuel[]): boolean => {
    // 返回 true 表示预算已耗尽
    if (simCount >= MAX_SIM_CALLS) return true;
    const theoryPower = opts.reduce((sum, opt) => sum + opt.power, 0);
    const theoryWaste = baseConfig.totalPower + theoryPower - host.targetPower;
    if (theoryWaste < 0 || theoryWaste > host.maxWaste + 10) return false;

    const branchConfigs = opts.map((opt, index) =>
      host.optToBranchConfig(opt, index, fuels[index]),
    );
    simCount += 1;
    const result = host.simulate(baseConfig, branchConfigs, primary);
    if (
      result.success &&
      result.waste != null &&
      result.waste >= 0 &&
      result.waste <= host.maxWaste
    ) {
      solutions.push(
        host.buildMixedSolutionOutput(branchConfigs, result, primary),
      );
    }
    return simCount >= MAX_SIM_CALLS;
  };

  // 2-branch: 1P + 1S，池 Top-24
  if (host.maxBranches >= 2) {
    const pOpts = host.getPrunedBranchOptions(primary, gap, 24);
    const sOpts = host.getPrunedBranchOptions(secondary, gap, 24);
    outer2: for (const po of pOpts) {
      for (const so of sOpts) {
        if (tryCombo([po, so], [primary, secondary])) break outer2;
      }
    }
  }

  // 3-branch: 2P+1S 与 1P+2S，池 Top-16，共享 sim 预算
  if (host.maxBranches >= 3 && simCount < MAX_SIM_CALLS) {
    const pOpts = host.getPrunedBranchOptions(primary, gap, 16);
    const sOpts = host.getPrunedBranchOptions(secondary, gap, 16);

    // 2P + 1S
    outer3a: for (let i = 0; i < pOpts.length; i += 1) {
      for (let j = i; j < pOpts.length; j += 1) {
        for (const so of sOpts) {
          if (
            tryCombo([pOpts[i], pOpts[j], so], [primary, primary, secondary])
          ) {
            break outer3a;
          }
        }
      }
    }

    // 1P + 2S
    if (simCount < MAX_SIM_CALLS) {
      outer3b: for (const po of pOpts) {
        for (let i = 0; i < sOpts.length; i += 1) {
          for (let j = i; j < sOpts.length; j += 1) {
            if (
              tryCombo(
                [po, sOpts[i], sOpts[j]],
                [primary, secondary, secondary],
              )
            ) {
              break outer3b;
            }
          }
        }
      }
    }
  }

  // 4-branch: 3P+1S / 2P+2S / 1P+3S，池 Top-12，共享 sim 预算
  if (host.maxBranches >= 4 && simCount < MAX_SIM_CALLS) {
    const pOpts = host.getPrunedBranchOptions(primary, gap, 12);
    const sOpts = host.getPrunedBranchOptions(secondary, gap, 12);

    // 3P + 1S
    outer4a: for (let i = 0; i < pOpts.length; i += 1) {
      for (let j = i; j < pOpts.length; j += 1) {
        for (let k = j; k < pOpts.length; k += 1) {
          for (const so of sOpts) {
            if (
              tryCombo(
                [pOpts[i], pOpts[j], pOpts[k], so],
                [primary, primary, primary, secondary],
              )
            ) {
              break outer4a;
            }
          }
        }
      }
    }

    // 2P + 2S
    if (simCount < MAX_SIM_CALLS) {
      outer4b: for (let i = 0; i < pOpts.length; i += 1) {
        for (let j = i; j < pOpts.length; j += 1) {
          for (let a = 0; a < sOpts.length; a += 1) {
            for (let b = a; b < sOpts.length; b += 1) {
              if (
                tryCombo(
                  [pOpts[i], pOpts[j], sOpts[a], sOpts[b]],
                  [primary, primary, secondary, secondary],
                )
              ) {
                break outer4b;
              }
            }
          }
        }
      }
    }

    // 1P + 3S
    if (simCount < MAX_SIM_CALLS) {
      outer4c: for (const po of pOpts) {
        for (let i = 0; i < sOpts.length; i += 1) {
          for (let j = i; j < sOpts.length; j += 1) {
            for (let k = j; k < sOpts.length; k += 1) {
              if (
                tryCombo(
                  [po, sOpts[i], sOpts[j], sOpts[k]],
                  [primary, secondary, secondary, secondary],
                )
              ) {
                break outer4c;
              }
            }
          }
        }
      }
    }
  }

  return solutions;
}
