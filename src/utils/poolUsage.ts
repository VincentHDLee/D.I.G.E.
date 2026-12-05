/**
 * 池投料使用情况与调度链结果的挂载（一句话定位：把「申请了多少、实际用了多少、
 * 为什么没用满」和「放宽了多少冗余、降了几档」写回每个方案与决策盘格子）。
 *
 * 为什么单独拆：这两组都是**只写结果对象**的附加信息，和求解、预检的计算无关。
 * 拆出来后 `poolDowngrade` 只负责循环，界面读的字段定义集中在同一处。
 */

import type {
  CalcParams,
  PoolAdjustInfo,
  PoolAdjustTraceStep,
  SolutionResult,
  WasteRelaxInfo,
} from "../types/calc";
import type { Fuel } from "../types/fuel";
import type { SudokuDecisionMatrix } from "../types/matrix";

/** 参评池的配置类型（与 `params.oscPools` 同形） */
type PoolCfg = NonNullable<CalcParams["oscPools"]>[number];

/**
 * - full：按申请量求解成功，未降档
 * - downgraded：降档后求解成功（含降到 0）
 * - exhausted：降到 0（或达到尝试上限）仍无解
 * - inactive：池未参与计算（关闭 / 空槽 / 燃料无效 / 投料量 ≤ 0）
 */
export type PoolUsageReason = "full" | "downgraded" | "exhausted" | "inactive";

export interface PoolUsageEntry {
  id: string;
  fuelId: string;
  /** 申请投料量（个/分）；未参与计算的池为 0 */
  requested: number;
  /** 实际采用的投料量上限（个/分） */
  used: number;
  /** requested − used */
  unused: number;
  reason: PoolUsageReason;
}

export interface PoolUsage {
  /** 所有参与计算的池的申请量之和 */
  requested: number;
  used: number;
  unused: number;
  reason: PoolUsageReason;
  /** 每个池的明细（与 params.oscPools 同序） */
  pools: PoolUsageEntry[];
}

/** 参评池的归一化口径：下标、燃料、设备上限与降档起点 */
export interface ActivePool {
  index: number;
  fuel: Fuel;
  deviceLimit: number;
  /** 归一化后的投料量（降档起点），不再截到一台满速 */
  requested: number;
}

const roundQty = (v: number) => Math.round(v * 1000) / 1000;

/** 汇总每个池的申请 / 实际 / 未用，给出方案级结论 */
export function buildPoolUsage(
  pools: PoolCfg[],
  active: ActivePool[],
  current: number[],
  exhausted: boolean,
): PoolUsage {
  const entries: PoolUsageEntry[] = pools.map((cfg, index) => {
    const id = String(cfg?.id ?? index);
    const fuelId = String(cfg?.fuelId ?? "none");
    const k = active.findIndex((a) => a.index === index);
    if (k < 0) {
      return {
        id,
        fuelId,
        requested: 0,
        used: 0,
        unused: 0,
        reason: "inactive",
      };
    }
    const requested = roundQty(active[k].requested);
    const used = exhausted ? 0 : roundQty(current[k]);
    const unused = roundQty(Math.max(0, requested - used));
    const reason: PoolUsageReason = exhausted
      ? "exhausted"
      : unused > 1e-9
        ? "downgraded"
        : "full";
    return { id, fuelId, requested, used, unused, reason };
  });
  const live = entries.filter((e) => e.reason !== "inactive");
  const requested = roundQty(live.reduce((s, e) => s + e.requested, 0));
  const used = roundQty(live.reduce((s, e) => s + e.used, 0));
  const reason: PoolUsageReason =
    live.length === 0
      ? "inactive"
      : exhausted
        ? "exhausted"
        : live.some((e) => e.reason === "downgraded")
          ? "downgraded"
          : "full";
  return {
    requested,
    used,
    unused: roundQty(Math.max(0, requested - used)),
    reason,
    pools: entries,
  };
}

/** 把 poolUsage 挂到每个方案与决策盘格子上（格子与 solutions 可能是同一对象，重复赋值无副作用） */
export function attachPoolUsage(
  result: SudokuDecisionMatrix,
  usage: PoolUsage,
): void {
  for (const s of result.solutions ?? []) {
    if (s && typeof s === "object") (s as SolutionResult).poolUsage = usage;
  }
  const grid = (result as { matrix?: unknown }).matrix;
  if (!Array.isArray(grid)) return;
  for (const row of grid) {
    if (!Array.isArray(row)) continue;
    for (const cell of row) {
      if (cell && typeof cell === "object") {
        (cell as Record<string, unknown>).poolUsage = usage;
      }
    }
  }
}

/** 调度链结果字段（挂到方案与格子上，缺省字段不写） */
export interface PoolAdjustAttachment {
  wasteRelax?: WasteRelaxInfo;
  poolAdjust?: PoolAdjustInfo;
  poolAdjustTrace?: PoolAdjustTraceStep[];
  timedOut?: boolean;
  /** 采用那次预检给出的最低富余（W，向上取整），PoolAdjustNotice 用 */
  requiredSurplusW?: number;
}

/** 写法同 attachPoolUsage：把调度链信息挂到每个方案与决策盘格子上 */
export function attachPoolAdjust(
  result: SudokuDecisionMatrix,
  info: PoolAdjustAttachment,
): void {
  const entries = Object.entries(info).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return;
  const apply = (target: Record<string, unknown>) => {
    for (const [k, v] of entries) target[k] = v;
  };
  for (const s of result.solutions ?? []) {
    if (s && typeof s === "object") apply(s as Record<string, unknown>);
  }
  const grid = (result as { matrix?: unknown }).matrix;
  if (!Array.isArray(grid)) return;
  for (const row of grid) {
    if (!Array.isArray(row)) continue;
    for (const cell of row) {
      if (cell && typeof cell === "object") {
        apply(cell as Record<string, unknown>);
      }
    }
  }
}
