/**
 * 发电方式相关的判定规则（纯函数，便于回归）。
 *
 * 背景：三种方式共用同一份 `CalcParams`，如果只按"开关是否打开"决定计算路径，
 * 从比例模式切回震荡/自定义后，旧模式的输入仍会参与计算。
 * 因此所有路径判定都必须**同时**看当前模式。
 */
import type { CalcParams } from "../../types/calc";

export type FeedMode = "oscillate" | "custom" | "ratio";

/**
 * 这次计算是否应该走比例方案。
 * 三个条件缺一不可：当前在比例模式、比例开关打开、确实有选中方案。
 */
export function shouldUseRatioCalculation(
  mode: FeedMode,
  ratioEnabled: boolean,
  hasPlan: boolean,
): boolean {
  return mode === "ratio" && ratioEnabled && hasPlan;
}

/**
 * 按模式投影参数。
 *
 * - `custom`：保留自定义常驻与自定义震荡池；
 * - `oscillate` / `ratio`：必须剥离，否则上一模式的输入会串进本次计算。
 */
export function projectParamsForMode(
  source: CalcParams,
  mode: FeedMode,
): CalcParams {
  if (mode === "custom") return source;
  return {
    ...source,
    oscPools: [],
    manualBaseLines: [],
    autoPlanBasePools: false,
  };
}

/** 该模式是否显示「燃料配置」区块；比例模式用行内主燃料点代替 */
export function showsFuelConfig(mode: FeedMode): boolean {
  return mode !== "ratio";
}
