/**
 * 自定义震荡池的蓄电需求计算（一句话定位：算出「池熄火时电网还差多少瓦、
 * 蓄电池能顶多久」，以及池零头支路的进料周期与「池到底有没有进仿真」的判定）。
 *
 * 池的零头支路是间歇供电：每 cycle = 2·D 秒投 1 个，燃烧 onDuration = min(burnTime, cycle) 秒，
 * 剩下 T_off = cycle − onDuration 秒这条支路完全不出力。
 * 方案的 waste 按平均功率算（平均功率里已含池的零头平均功率 remW），
 * 所以 T_off 期间电网实际缺口 ≈ remW − waste，只能由蓄电池可用电量兜底：
 *
 *   E = capacity × (1 − MIN_BATTERY_CUTOFF%)
 *   (remW − waste) × T_off ≤ E   ⇔   waste ≥ remW − E / T_off = W_need
 *
 * 例：武陵高容池 0.5/分 → 向下取档 1/64，T_off = 128 − 40 = 88s，remW = 2000W，
 *     E = 85000J（安全线），W_need ≈ 2000 − 95000/88 ≈ 920.5W。
 *
 * 多池保守估计：remW 相加、T_off 取最大值（等价于假设所有池同时熄火、且都熄火最久）。
 * 真实相位错开时缺口更小，所以这个估计只会多剔除、不会漏剔除。
 *
 * 整体 fail-open：任何异常都返回 null，调用方按「无预检」处理，绝不因预检本身出错而丢解。
 */

import type { CalcParams } from "../types/calc";
import { CONSTANTS, resolveFuel } from "./constants";
import { normalizeDeviceLimit, poolPowerForRate } from "./oscBudget";
import { resolvePoolGateAllowed } from "./poolGatePolicy";
import { USABLE_JOULES } from "./ripple";

/** 剔除阈值在 W_need 之上再留的裕量（W）：吸收电池初始相位与仿真取整误差 */
export const POOL_SURPLUS_MARGIN_W = 20;

export interface PoolBatteryNeed {
  /** 所有带零头的池的零头平均功率之和（W） */
  remW: number;
  /** 最长的熄火时长（s） */
  tOff: number;
  /** 蓄电池可用电量（J）= 容量 × (1 − 下限%) */
  usableEnergy: number;
  /** 最低富余功率（W）；≤ 0 表示电池足够兜底，不需要富余 */
  wNeed: number;
  /** 参与估计的池数 */
  poolCount: number;
}

/**
 * 汇总所有带零头的池需要多少富余功率。
 * 过滤口径与 `FactoryDesigner` 构造函数一致：关闭 / 空槽 / 燃料无效 / 投料量 ≤ 0 都不参与。
 */
export function computePoolBatteryNeed(
  params: CalcParams,
): PoolBatteryNeed | null {
  try {
    let remW = 0;
    let tOff = 0;
    let poolCount = 0;
    for (const cfg of params.oscPools ?? []) {
      // 过滤口径与 FactoryDesigner 构造函数一致
      if (!cfg || cfg.enabled === false) continue;
      if (!cfg.fuelId || cfg.fuelId === "none") continue;
      const fuel = resolveFuel(cfg.fuelId, params.fuelOverrides);
      if (!fuel) continue;
      const perMin = Number(cfg.maxPerMin) || 0;
      if (!(perMin > 0)) continue;
      const gateAllowed = resolvePoolGateAllowed(cfg, params);
      const rated = poolPowerForRate(fuel, perMin, {
        deviceLimit: normalizeDeviceLimit(cfg.deviceLimit),
        gateAllowed,
        exactRate: gateAllowed,
      });
      const d = rated.remainderDenominator;
      if (d == null || !(d > 0) || !(rated.remainderWatt > 0)) continue;
      // 与 FactoryDesigner.poolSegments 同口径：cycle = 2·D，onDuration = min(burnTime, cycle)
      const cycle = 2 * d;
      const off = cycle - Math.min(fuel.burnTime, cycle);
      if (!(off > 0)) continue;
      remW += rated.remainderWatt;
      tOff = Math.max(tOff, off);
      poolCount += 1;
    }
    if (poolCount === 0 || !(tOff > 0)) return null;
    const usableEnergy = USABLE_JOULES;
    const wNeed = remW - usableEnergy / tOff;
    if (!Number.isFinite(wNeed)) return null;
    return { remW, tOff, usableEnergy, wNeed, poolCount };
  } catch {
    return null;
  }
}

/** 侧栏展示用：至少需要的富余（W，向上取整，含裕量）；不需要时返回 null */
export function poolSurplusHintWatt(
  need: PoolBatteryNeed | null,
): number | null {
  if (!need || !(need.wNeed > 0)) return null;
  return Math.ceil(need.wNeed + POOL_SURPLUS_MARGIN_W);
}

/**
 * 每个会进仿真的池零头支路的进料周期（s）= 2·D。
 * 口径与 FactoryDesigner.poolBranches 一致：remainderDenominator > 0 且 remainderWatt > 0。
 */
export function computePoolFeedCycles(params: CalcParams): number[] {
  try {
    const cycles: number[] = [];
    for (const cfg of params.oscPools ?? []) {
      if (!cfg || cfg.enabled === false) continue;
      if (!cfg.fuelId || cfg.fuelId === "none") continue;
      const fuel = resolveFuel(cfg.fuelId, params.fuelOverrides);
      if (!fuel) continue;
      const perMin = Number(cfg.maxPerMin) || 0;
      if (!(perMin > 0)) continue;
      const gateAllowed = resolvePoolGateAllowed(cfg, params);
      const rated = poolPowerForRate(fuel, perMin, {
        deviceLimit: normalizeDeviceLimit(cfg.deviceLimit),
        gateAllowed,
        exactRate: gateAllowed,
      });
      const d = rated.remainderDenominator;
      if (d == null || !(d > 0) || !(rated.remainderWatt > 0)) continue;
      cycles.push(2 * d);
    }
    return cycles;
  } catch {
    return [];
  }
}

export interface PoolSimShape {
  period?: number;
  branchCount?: number;
  burnStateLog?: unknown[];
}

/**
 * 热能池那一路是否真的参与了电量仿真：
 * 1. period 必须是每个池进料周期的整数倍（只看系统分支的周期，例如 90s 对 128s，说明池没进仿真）；
 * 2. burnStateLog 的行数 ≥ 系统分支数 + 池分支数（每条进入 oscillatingBranches 的支路各占一行）。
 * 不满足的方案，其 minBattery 是把池当恒定功率算出来的，不能算可行。
 * 没有 period 字段的对象（自测桩）不做判断。
 */
export function isPoolBranchSimulated(
  sol: PoolSimShape,
  cycles: number[],
): boolean {
  if (cycles.length === 0) return true;
  const period = sol.period;
  if (typeof period !== "number") return true;
  if (!(period > 0) || !Number.isFinite(period)) return false;
  for (const c of cycles) {
    const k = period / c;
    const n = Math.round(k);
    if (n < 1 || Math.abs(k - n) > 1e-6) return false;
  }
  if (Array.isArray(sol.burnStateLog)) {
    const branches = Number(sol.branchCount) || 0;
    if (sol.burnStateLog.length < branches + cycles.length) return false;
  }
  return true;
}

/**
 * 按方案浪费估算电池最低电量（%）。
 *
 * 电池在熄火段需要补上的能量 ≈ (remW − waste) × T_off，
 * 因此最低电量 = 1 − 该能量 / 容量。用于黄档提示"还能加多少用电器"。
 */
export function poolEstimatedFloorPercent(
  need: Pick<PoolBatteryNeed, "remW" | "tOff"> | null,
  waste: number,
  capacity = CONSTANTS.BATTERY_CAPACITY,
): number | null {
  if (!need || !(capacity > 0)) return null;
  if (!Number.isFinite(waste) || waste < 0) return null;
  const drainedJ = Math.max(0, need.remW - waste) * need.tOff;
  const floor = 1 - drainedJ / capacity;
  return Math.max(0, Math.min(1, floor)) * 100;
}
