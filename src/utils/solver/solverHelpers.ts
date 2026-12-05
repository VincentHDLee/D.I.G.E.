/**
 * 求解器内部的纯辅助（一句话定位：**去重签名与组合枚举，不需要求解器状态**）。
 *
 * 从 FactoryDesigner 拆出来的第四块：它们只吃参数、吐字符串或数组，
 * 放在独立模块里既能单独测，也避免求解器主类继续膨胀。
 */

import type { OscillatingSolutionInput } from "../simulation/solutionOutput";

/** 候选去重签名：燃料、分母、限速、支路数、四项指标都取到足够精度 */
export function buildSolutionSignature(
  solution: OscillatingSolutionInput,
): string {
  const round = (value: number, digits: number): number => {
    const factor = 10 ** digits;
    return Math.round(value * factor) / factor;
  };

  const branchKey = (solution.branches || [])
    .map((b) => {
      const fid = b.fuelId ?? b.fuel?.id ?? solution.fuel.id;
      const d = b.denominator;
      const lim =
        b.limiterSpeed == null || !Number.isFinite(b.limiterSpeed)
          ? "n"
          : String(b.limiterSpeed);
      return `${fid}:${d}:${lim}`;
    })
    .join(",");

  return [
    solution.isMixed ? "mix" : "mono",
    branchKey,
    solution.branchCount,
    round(solution.avgPower, 1),
    round(solution.waste, 1),
    round(solution.variance, 2),
    round(solution.minBatteryPercent, 1),
  ].join("|");
}
