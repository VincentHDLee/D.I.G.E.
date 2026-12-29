/**
 * 预检报告组装（一句话定位：按「池有没有进仿真 + 富余够不够」筛候选，并产出一份
 * 能直接喂给诊断弹窗的报告）。
 *
 * 为什么单独拆：`filterByPoolBattery` 是纯筛选手，`solveWithPoolPrecheck` 是 worker
 * 的唯一入口（筛选后建 3×3 矩阵）。两者合起来只依赖 `poolPrecheckNeed` 的三个判定，
 * 与调整链无关。
 */

import type { CalcParams, SolutionResult } from "../types/calc";
import type { SudokuDecisionMatrix } from "../types/matrix";
import { poolWasteThresholds } from "./batteryMargin";
import { buildSudokuDecisionMatrix } from "./decisionMatrix";
import {
  computePoolBatteryNeed,
  computePoolFeedCycles,
  isPoolBranchSimulated,
  POOL_SURPLUS_MARGIN_W,
  type PoolBatteryNeed,
  type PoolSimShape,
} from "./poolPrecheckNeed";
import { USABLE_JOULES } from "./ripple";

/** 预检报告：需求 + 剔除统计，直接给诊断弹窗 */
export interface PoolPrecheckReport extends PoolBatteryNeed {
  /** 硬线对应的最低富余功率，含预检裕量 */
  requiredWaste: number;
  /** 预检前候选解数量 */
  total: number;
  /** 被剔除的数量（含下面的 unsimulated） */
  removed: number;
  /** 其中因热能池那一路未真正参与仿真 / 周期不是池进料周期整数倍而剔除的数量 */
  unsimulated?: number;
  /**
   * 黄档阈值：低于它才需要过渡告警（电池最低 <15%）。
   * 剔除线是 requiredWaste，两者之间为「能用但余量薄」。
   */
  warnWaste?: number;
  /** 候选非空但全部被剔除 */
  allRemoved: boolean;
}

/**
 * 按预检剔除不可行的解：
 * - 热能池那一路没有真正参与仿真的解（见 isPoolBranchSimulated）；
 * - waste 不足以让电池撑过池熄火的解。
 * fail-open：出错时原样返回、report 为 null。
 */
export function filterByPoolBattery<
  T extends { waste: number; effectiveParams?: CalcParams } & PoolSimShape,
>(
  params: CalcParams,
  candidates: T[],
): { kept: T[]; report: PoolPrecheckReport | null } {
  try {
    // 每批候选来自同一轮求解，整批回退到禁用准入口时改用实际投料路径。
    const actual = candidates[0]?.effectiveParams;
    const applied =
      actual && candidates.every((s) => s.effectiveParams === actual)
        ? actual
        : params;
    const cycles = computePoolFeedCycles(applied);
    const simulated = candidates.filter((s) =>
      isPoolBranchSimulated(s, cycles),
    );
    const unsimulated = candidates.length - simulated.length;
    const need = computePoolBatteryNeed(applied);
    if (!need || !(need.wNeed > 0)) {
      if (unsimulated === 0) return { kept: candidates, report: null };
      const usableEnergy = USABLE_JOULES;
      return {
        kept: simulated,
        report: {
          remW: need?.remW ?? 0,
          tOff: need?.tOff ?? 0,
          usableEnergy: need?.usableEnergy ?? usableEnergy,
          wNeed: need?.wNeed ?? 0,
          poolCount: need?.poolCount ?? cycles.length,
          requiredWaste: 0,
          total: candidates.length,
          removed: unsimulated,
          unsimulated,
          allRemoved: candidates.length > 0 && simulated.length === 0,
        },
      };
    }
    const { requiredWaste, warnWaste } = poolWasteThresholds(
      need,
      POOL_SURPLUS_MARGIN_W,
    );
    const kept = simulated.filter(
      (s) => Number.isFinite(s.waste) && s.waste >= requiredWaste,
    );
    return {
      kept,
      report: {
        ...need,
        requiredWaste,
        warnWaste,
        total: candidates.length,
        removed: candidates.length - kept.length,
        unsimulated,
        allRemoved: candidates.length > 0 && kept.length === 0,
      },
    };
  } catch {
    return { kept: candidates, report: null };
  }
}

/**
 * worker 入口：在完整候选集上预检后再建 3×3 矩阵。
 * 全部被剔除时返回空矩阵 + report.allRemoved=true，App 据此给出「至少需要 X W 富余」的原因。
 * fail-open：预检出错时按原候选集建矩阵。
 */
export function solveWithPoolPrecheck(
  params: CalcParams,
  candidates: SolutionResult[],
  secondaryId?: string | null,
): { result: SudokuDecisionMatrix; report: PoolPrecheckReport | null } {
  let kept = candidates;
  let report: PoolPrecheckReport | null = null;
  try {
    const filtered = filterByPoolBattery(params, candidates);
    kept = filtered.kept;
    report = filtered.report;
  } catch {
    kept = candidates;
    report = null;
  }
  return { result: buildSudokuDecisionMatrix(kept, secondaryId), report };
}
