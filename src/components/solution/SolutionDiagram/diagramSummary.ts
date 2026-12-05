/**
 * 震荡支路的表头文案与设备计数（一句话定位：把「这批支路该怎么念、一共花多少设备」
 * 从组件里拆成只吃数据的纯函数）。
 *
 * 为什么单独拆：这三段原本都是 `useMemo` 里的纯计算，输入只有方案切片与 locale。
 * 混在 980 行组件里既不能单测，也看不出到底读了哪些字段；搬出来后输入面一眼可见。
 */

import type { OscillatingBranch } from "../../../types/calc";
import { FUEL_OPTIONS, SECONDARY_FUEL_OPTIONS } from "../../../utils/constants";
import { branchDeviceCount } from "../../../utils/oscBudget";
import type { DiagramFuelRef } from "./diagramTypes";

/** 未知燃料占位，避免与真实燃料 id 撞名 */
const UNKNOWN_FUEL = "__unknown__";

/** 计算这三项需要的方案切片（不传整个 `SolutionResult`） */
export interface DiagramFuelSlice {
  /** 已归一化的震荡支路（调用方保证是数组，null 已在组件侧折成空数组） */
  oscillating: OscillatingBranch[];
  /** 方案层面的震荡燃料（可能与单条支路的 `fuelId` 不同） */
  oscillatingFuel?: DiagramFuelRef | null;
  /** 方案主燃料，作为震荡燃料缺失时的兜底 */
  fuel?: DiagramFuelRef | null;
  /** 是否为多燃料混合方案 */
  isMixed?: boolean;
}

/** 兜底燃料 id：先看震荡燃料，再看方案主燃料 */
function resolveFallbackFuelId(slice: DiagramFuelSlice): string | undefined {
  return slice.oscillatingFuel?.id || slice.fuel?.id;
}

/** 兜底燃料名：震荡燃料名 → 方案主燃料名，按 locale 再按 en */
function resolveFallbackFuelName(
  slice: DiagramFuelSlice,
  locale: string,
): string {
  return (
    slice.oscillatingFuel?.name?.[locale] ||
    slice.oscillatingFuel?.name?.en ||
    slice.fuel?.name?.[locale] ||
    slice.fuel?.name?.en ||
    ""
  );
}

/**
 * 按分支燃料聚合表头文案，避免混合方案误显示「N × 单一 oscillatingFuel」。
 * 单燃料只返回燃料名（外层用支路条数当数量）；多燃料返回完整「1×A + 1×B」。
 */
export function buildOscillatingHeaderLabel(
  slice: DiagramFuelSlice,
  locale: string,
): string {
  if (slice.oscillating.length === 0) return "";

  const fallbackFuelId = resolveFallbackFuelId(slice);
  const fallbackFuelName = resolveFallbackFuelName(slice, locale);

  const groups = new Map<string, { count: number; label: string }>();
  for (const branch of slice.oscillating) {
    const fuelId = branch.fuelId || fallbackFuelId || UNKNOWN_FUEL;
    const meta =
      FUEL_OPTIONS.find((f) => f.id === fuelId) ||
      SECONDARY_FUEL_OPTIONS.find((f) => f.id === fuelId);
    const label =
      meta?.name?.[locale] ||
      meta?.name?.en ||
      (fuelId !== UNKNOWN_FUEL ? fuelId : fallbackFuelName) ||
      fallbackFuelName ||
      fuelId;
    const prev = groups.get(fuelId);
    if (prev) {
      prev.count += 1;
    } else {
      groups.set(fuelId, { count: 1, label });
    }
  }

  const parts = Array.from(groups.values()).map(
    (group) => `${group.count}×${group.label}`,
  );
  if (groups.size <= 1) {
    return parts[0]?.replace(/^\d+×/, "") || fallbackFuelName;
  }
  return parts.join(" + ");
}

/** 表头是否需要标注每种燃料：混编方案，或支路燃料与方案震荡燃料不一致 */
export function oscillatingHasMultipleFuels(slice: DiagramFuelSlice): boolean {
  const { oscillating, oscillatingFuel, isMixed } = slice;
  if (oscillating.length === 0) return false;

  const fallbackFuelId = resolveFallbackFuelId(slice);
  const ids = new Set(
    oscillating.map(
      (branch) => branch.fuelId || fallbackFuelId || UNKNOWN_FUEL,
    ),
  );
  return (
    Boolean(isMixed) ||
    ids.size > 1 ||
    oscillating.some(
      (branch) =>
        Boolean(branch.fuelId) &&
        oscillatingFuel?.id != null &&
        branch.fuelId !== oscillatingFuel.id,
    )
  );
}

/**
 * 方案设备占用：每支 取货口 1 + 存货口 2 + 热能池 1 + 分流器/汇流器各 1。
 * 空支路表直接返回 0。
 */
export function sumOscillatingDeviceCount(
  oscillating: OscillatingBranch[],
): number {
  return oscillating.reduce((sum, branch) => {
    const split2 = branch.splitterCount?.split2 ?? 0;
    const split3 = branch.splitterCount?.split3 ?? 0;
    return (
      sum +
      branchDeviceCount(split2, split3, 0, Boolean(branch.requiresLimiter))
    );
  }, 0);
}
