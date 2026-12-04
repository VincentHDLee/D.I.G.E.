/**
 * 纹波判据。
 *
 * 单通道占空比 d = r / 满速，单周期纹波 = E·(1−d)。
 * 电池可用电量 `USABLE_J` 决定了每条非满速通道的**占空比下限**；
 * 多条通道同相时纹波线性叠加，故取保守上界。
 *
 * 判据只用于"提前淘汰必然失败的候选"与"解释失败原因"，
 * 最终仍以整厂仿真为准（相位交错可以让聚合纹波小于逐条之和）。
 */
import { resolveFuel } from "./constants";

export interface FuelPhysics {
  fuelId: string;
  /** 燃烧时长（秒） */
  burnTimeSec: number;
  /** 单件能量（焦耳） */
  energyJ: number;
  /** 单支路满速投料（个/分） */
  fullSpeedPerMin: number;
}

/** 电池可用电量：容量 ×(1 − 最低电量比例) */
/**
 * 可用于缓冲的电量（J）。
 *
 * 一个地区摆满用电设备约 15000 的耗电，电池余量必须留够，
 * 因此安全线取 85000（而非容量 ×(1−5%) 的 95000）。
 */
export const USABLE_JOULES = 85000;

/**
 * 池方案的过渡告警分档（可用电量口径）。
 *
 * - ≤ GUARD(85000)：电池最低只放到 15%，加用电器也不易停电 → 绿色
 * - GUARD..WARN(95000)：最低 5%–15%，余量薄 → 黄色，保留并提示具体电量
 * - ≥ WARN(95000)：已压到 5% 下限附近甚至更低 → 判死剔除
 *
 * 95000 与 100000×(1−5%) 恰好重合，因此红档就是"已经贴着断电线下限"。
 */
export const POOL_GUARD_USABLE_J = 85000;
export const POOL_WARN_USABLE_J = 95000;

export function usableJoules(): number {
  return USABLE_JOULES;
}

/** 解析燃料的物理量；未知燃料返回 null，由调用方决定如何报错 */
export function physicsOf(
  fuelId: string,
  overrides?: Record<string, { power?: number; burnTime?: number }>,
): FuelPhysics | null {
  const fuel = resolveFuel(fuelId, overrides);
  if (!fuel) return null;
  const burnTime = Number(fuel.burnTime);
  const power = Number(fuel.power);
  if (!(burnTime > 0) || !(power > 0)) return null;
  return {
    fuelId,
    burnTimeSec: burnTime,
    energyJ: power * burnTime,
    fullSpeedPerMin: 60 / burnTime,
  };
}

/**
 * 单通道纹波下限（个/分）。
 * 单件能量已小于可用电量时返回 0 —— 这类燃料在任何占空比下都安全。
 */
export function rippleFloorPerMin(
  physics: FuelPhysics,
  usable = usableJoules(),
): number {
  if (!(physics.energyJ > usable)) return 0;
  const minDuty = 1 - usable / physics.energyJ;
  return physics.fullSpeedPerMin * minDuty;
}

export interface RippleLane {
  fuelId: string;
  ratePerMin: number;
}

/**
 * 聚合纹波（最坏同相）。满速通道（速率 ≥ 满速）纹波为 0。
 */
export function aggregateRippleJ(
  lanes: RippleLane[],
  resolve: (fuelId: string) => FuelPhysics | null,
  _usable = usableJoules(),
): number {
  let total = 0;
  for (const lane of lanes) {
    const physics = resolve(lane.fuelId);
    if (!physics) continue;
    const duty = Math.min(1, lane.ratePerMin / physics.fullSpeedPerMin);
    const swing = physics.energyJ * (1 - duty);
    if (swing > 0) total += swing;
  }
  return total;
}

/** 逐通道是否都高于下限 */
export function lanesAboveFloor(
  lanes: RippleLane[],
  resolve: (fuelId: string) => FuelPhysics | null,
  usable = usableJoules(),
): boolean {
  for (const lane of lanes) {
    const physics = resolve(lane.fuelId);
    if (!physics) return false;
    const floor = rippleFloorPerMin(physics, usable);
    if (lane.ratePerMin > 0 && lane.ratePerMin < floor - 1e-9) return false;
  }
  return true;
}
