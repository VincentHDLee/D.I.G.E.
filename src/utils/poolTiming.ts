import { CONSTANTS, type Fuel } from "./constants";
import {
  branchArrivalTimes,
  branchGatePeriodSlots,
  splitPathOfDenominator,
} from "./inputRate";
import type { PoolRatePower } from "./oscBudget";

export interface PoolSegment {
  constant: number;
  pulseWatt: number;
  /** 一轮到达序列的真实周期，含准入口成串放行。 */
  cycle: number;
  /** 每次燃烧时长。 */
  onDuration: number;
  averageWatt: number;
  /** 非均匀投料时，记录本周期内各份燃料开始燃烧的时刻。 */
  burnStarts?: number[];
}

/** 只保留一个周期的起点，供预检和无仿真日志的图表使用。 */
export function buildPoolSegment(
  fuel: Fuel,
  rated: PoolRatePower,
): PoolSegment {
  const cycle = CONSTANTS.BELT_INTERVAL * (rated.remainderDenominator ?? 0);
  const seg: PoolSegment = {
    constant: rated.bands.watt,
    pulseWatt: fuel.power,
    cycle,
    onDuration: Math.min(fuel.burnTime, cycle),
    averageWatt: rated.watt,
  };
  const localD = rated.remainderLocalDenominator;
  const k = rated.remainderLimiterPerMin / 6;
  if (!localD || rated.remainderLimiterPerMin === 30 || localD % k === 0)
    return seg;
  const path = splitPathOfDenominator(localD);
  if (!path) return seg;
  const period = branchGatePeriodSlots(k, path) * CONSTANTS.BELT_INTERVAL;
  const arrivals = branchArrivalTimes(k, path, 0, period);
  // 选档保证一轮燃烧总时长不超过周期。先排前一轮，处理跨周期的等待。
  let end = -period;
  for (const at of arrivals) end = Math.max(at - period, end) + seg.onDuration;
  const burnStarts = arrivals.map((at) => {
    const start = Math.max(at, end);
    end = start + seg.onDuration;
    return start;
  });
  return { ...seg, cycle: period, burnStarts };
}

export function longestPoolOffTime(segment: PoolSegment): number {
  const { cycle, onDuration, burnStarts } = segment;
  if (!burnStarts?.length) return cycle - onDuration;
  return burnStarts.reduce((max, start, i) => {
    const next = burnStarts[i + 1] ?? burnStarts[0] + cycle;
    return Math.max(max, next - start - onDuration);
  }, 0);
}
