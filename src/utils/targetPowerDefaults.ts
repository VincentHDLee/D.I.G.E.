/**
 * 目标发电量：随机取值与「用户是否亲手设过」的判定
 * （一句话定位：**没设过就每次打开重新随机，设过就永远听用户的**）。
 *
 * 规则来源：默认不再是一个固定瓦数，而是按建设地区随机——
 * 四号谷地 4000–6000（σ 覆盖半个区间需 1.5 个标准差）、武陵 7000–13000（2.0 个），
 * 结果必须是 5 的整数倍。
 *
 * 「是否设过」用一条独立的本地标记，而不是靠"值与默认相等"判断——
 * 用户完全可能把值改成恰好等于某个常量，那不该被当成"没设过"。
 */

import type { FactoryRegion } from "../types/calc";

/** 随机瓦数的地区参数 */
export interface RandomTargetPowerRule {
  min: number;
  max: number;
  /** 半个区间相当于几个标准差；越大越集中在中点 */
  sigma: number;
}

export const RANDOM_TARGET_POWER_RULES: Record<
  FactoryRegion,
  RandomTargetPowerRule
> = {
  valley: { min: 4000, max: 6000, sigma: 1.5 },
  wuling: { min: 7000, max: 13000, sigma: 2 },
  /** 自由建造没有地区约束，取两个地区的并集区间 */
  free: { min: 4000, max: 13000, sigma: 2 },
};

/** 把数值收进 [min, max] 并对齐到 5 的整数倍 */
function roundToFive(value: number, min: number, max: number): number {
  const clamped = Math.min(max, Math.max(min, value));
  return Math.round(clamped / 5) * 5;
}

/**
 * 按地区取一个随机目标发电量。
 *
 * @param region 当前建设地区
 * @param rng 0..1 的随机源，默认 `Math.random`；测试传入固定值以获得确定性
 */
export function randomTargetPowerForRegion(
  region: FactoryRegion,
  rng: () => number = Math.random,
): number {
  const rule = RANDOM_TARGET_POWER_RULES[region];
  const mid = (rule.min + rule.max) / 2;
  const sigma = (rule.max - mid) / rule.sigma;

  // Box-Muller：两个均匀分布换一个标准正态
  const u1 = Math.min(Math.max(rng(), Number.EPSILON), 1 - Number.EPSILON);
  const u2 = Math.min(Math.max(rng(), 0), 1);
  const normal = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);

  return roundToFive(mid + sigma * normal, rule.min, rule.max);
}

/**
 * 启动时该用哪个目标发电量。
 *
 * - 用户设过 → 用存档里的值（尊重用户的数字，哪怕它恰好等于某次随机的结果）；
 * - 没设过 → 按当前地区重新随机，因此**每次打开都不一样**。
 */
export function resolveStartupTargetPower(input: {
  region: FactoryRegion;
  storedTargetPower: number | null | undefined;
  touched: boolean;
  rng?: () => number;
}): number {
  const { region, storedTargetPower, touched, rng } = input;
  if (touched && typeof storedTargetPower === "number") {
    return storedTargetPower;
  }
  return randomTargetPowerForRegion(region, rng);
}

/**
 * 切换建设地区时目标发电量怎么变。
 *
 * - 没设过 → 按新地区重新随机（谷地和武陵的功率区间本来就不同）；
 * - 设过 → 保持用户输入不变，不替用户做决定。
 */
export function resolveRegionChangeTargetPower(input: {
  nextRegion: FactoryRegion;
  touched: boolean;
  currentTargetPower: number;
  rng?: () => number;
}): number {
  const { nextRegion, touched, currentTargetPower, rng } = input;
  if (touched) return currentTargetPower;
  return randomTargetPowerForRegion(nextRegion, rng);
}
