/**
 * 发电方式相关的判定规则（纯函数，便于回归）。
 *
 * 背景：三种方式共用同一份 `CalcParams`，如果只按"开关是否打开"决定计算路径，
 * 切回震荡/自定义后，旧模式的输入仍会参与计算。
 * 因此所有路径判定都必须**同时**看当前模式。
 */
import type { CalcParams } from "../types/calc";
import type { FeedMode } from "../types/feedMode";

/**
 * 按模式投影参数。
 *
 * - `custom`：保留自定义常驻与自定义震荡池；
 * - `oscillate`：必须剥离，否则上一模式的池配置会串进本次计算。
 * - `binary`：不进入求解路径，按同一条剥离规则处理以免误带自定义参数。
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
    // 普通模式始终允许双轨；只有高级模式下用户显式关闭才禁止自动常驻。
    autoPlanBasePools: true,
    autoPhase: false,
    phaseOffsetBranch1: 0,
    phaseOffsetBranch2: 0,
    phaseOffsetBranch3: 0,
    phaseOffsetBranch4: 0,
  };
}
