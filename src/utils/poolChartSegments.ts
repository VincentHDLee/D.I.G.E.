/**
 * 图表层用的自定义震荡池分段 + 日志步长。
 *
 * 口径与 FactoryDesigner.poolSegments 完全一致（splitPoolFeed → poolPowerForRate →
 * normalizeDeviceLimit），图表层不自己推公式：
 * - 亮灯段高度 = pulseWatt（燃料瞬时功率，例如高容武陵 6400 W）；
 * - 标题 / 摘要 / 图例判断 = averageWatt（poolPowerForRate().watt，例如 1/64 时 2000 W）。
 */
import type { CalcParams } from "../types/calc";
import { resolveFuel } from "./constants";
import { rateConfiguredPool } from "./oscBudget";
import { splitPoolFeed } from "./poolFeedSplit";
import { buildPoolSegment, type PoolSegment } from "./poolTiming";

export type { PoolSegment } from "./poolTiming";

export type PoolSegments = PoolSegment[];

/** 由参数里的 oscPools 生成分段（与仿真同口径；含 fuelOverrides、设备上限规范化） */
export function buildPoolSegments(
  params:
    | Pick<
        CalcParams,
        | "oscPools"
        | "fuelOverrides"
        | "factoryRegion"
        | "excludeItemGateLimiter"
      >
    | null
    | undefined,
): PoolSegments {
  const out: PoolSegments = [];
  for (const pool of params?.oscPools ?? []) {
    if (!pool || pool.enabled === false) continue;
    if (!pool.fuelId || pool.fuelId === "none") continue;
    const fuel = resolveFuel(pool.fuelId, params?.fuelOverrides);
    if (!fuel) continue;
    const feed = splitPoolFeed(
      pool.fuelId,
      pool.maxPerMin,
      params?.fuelOverrides,
    );
    if (!feed.active) continue;
    const rated = rateConfiguredPool(fuel, pool, params ?? {});
    if (rated.feasible) out.push(buildPoolSegment(fuel, rated));
  }
  return out;
}

/** 第 seconds 秒的池瞬时功率（满速带恒定 + 余量方波） */
export function poolWattAt(
  segments: PoolSegments | null | undefined,
  seconds: number,
): number {
  if (!segments || segments.length === 0) return 0;
  return segments.reduce((sum, seg) => {
    const position =
      seg.cycle > 0 ? ((seconds % seg.cycle) + seg.cycle) % seg.cycle : 0;
    const lit = seg.burnStarts
      ? seg.burnStarts.some(
          (start) =>
            (position - start + seg.cycle) % seg.cycle < seg.onDuration,
        )
      : position < seg.onDuration;
    return sum + seg.constant + (lit ? seg.pulseWatt : 0);
  }, 0);
}

/** 全部池的平均功率之和（W） */
export function poolAverageWatt(
  segments: PoolSegments | null | undefined,
): number {
  return segments?.reduce((sum, seg) => sum + seg.averageWatt, 0) ?? 0;
}

/**
 * 每个日志点代表的秒数：优先用仿真给出的 logSecondsPerPoint；
 * 缺省时按仿真 sampleStep 同规则兜底（period < 2000 → 1，否则 ceil(period/500)），
 * 不能直接当 1，否则 5760 s 周期会被画成 480 s。
 */
export function resolveLogSecondsPerPoint(
  solution:
    | { logSecondsPerPoint?: unknown; period?: unknown }
    | null
    | undefined,
): number {
  const step = Number(solution?.logSecondsPerPoint);
  if (Number.isFinite(step) && step > 0) return step;
  const period = Number(solution?.period);
  if (!Number.isFinite(period) || period < 2000) return 1;
  return Math.max(1, Math.ceil(period / 500));
}
