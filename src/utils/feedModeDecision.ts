/**
 * 发电方式切换的判定（一句话定位：**"切过去能不能直接显示旧结果"只由一个纯函数回答**）。
 *
 * 为什么抽出来：这条规则以前埋在 `setFeedMode` 的 if/else 里，
 * 一旦改错，表现是"看到的是按旧参数算的方案"——界面上完全看不出来。
 * 抽成纯函数后可以用 node:test 直接覆盖三种结局，不需要渲染组件。
 */

import type { CalcParams } from "../types/calc";
import type { FeedMode } from "../types/feedMode";
import { type CalcInputSnapshot, sameCalcInput } from "./calcInputSnapshot";

/** 模式快照里与判定相关的最小形状 */
export interface SwitchableSnapshot {
  input: CalcInputSnapshot<CalcParams> | null;
}

export type ModeSwitchOutcome =
  /** 缓存命中且输入未变：直接还原，不重算 */
  | "restore"
  /** 有缓存但输入变了：清空视图并提示「参数已修改」，旧快照仍保留供还原 */
  | "stale"
  /** 从没算过：清空视图并安排一次补算 */
  | "empty";

export function decideModeSwitch(
  cached: SwitchableSnapshot | null | undefined,
  currentInput: CalcInputSnapshot<CalcParams>,
): ModeSwitchOutcome {
  if (!cached || cached.input == null) return "empty";
  return sameCalcInput(cached.input, currentInput) ? "restore" : "stale";
}

/**
 * 从本地存储还原上次使用的发电方式。
 *
 * 历史包袱：旧版本存在 "ratio"（比例供能已移除），必须回落到震荡发电，
 * 否则会拿到一个不存在的模式。
 */
export function resolveInitialFeedMode(saved: string | null): FeedMode {
  if (saved === "custom" || saved === "binary") return saved;
  return "oscillate";
}

/** 旧分享码不携带发电方式。只在有高级设置会被普通模式清空时切换。 */
export function shareNeedsCustomMode(params: CalcParams): boolean {
  return (
    params.autoPhase === true ||
    [
      params.phaseOffsetBranch1,
      params.phaseOffsetBranch2,
      params.phaseOffsetBranch3,
      params.phaseOffsetBranch4,
    ].some((offset) => (offset ?? 0) !== 0) ||
    !!params.manualBaseLines?.some((line) => line.count > 0) ||
    !!params.oscPools?.some(
      (pool) => pool.enabled !== false && pool.fuelId && pool.fuelId !== "none",
    )
  );
}

/** 本次自动保存该做什么 */
export type AutosaveAction =
  /** URL 会话：整体不写存档 */
  | "disabled"
  /** 刚载入过一份存档：这次跳过，避免把载入的参数当用户改动写回 */
  | "skip-once"
  /** 正常写入当前激活存档 */
  | "write";

export function decideAutosave(state: {
  isUrlSession: boolean;
  pendingSkip: boolean;
}): AutosaveAction {
  if (state.isUrlSession) return "disabled";
  return state.pendingSkip ? "skip-once" : "write";
}
