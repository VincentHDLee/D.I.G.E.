/**
 * 时间窗口概览：形状选点只作真实索引，不插值制造新点。
 * 均值近似单独明确标记，只从已有周期日志派生展示估计值；不重跑仿真。
 * LTTB 保留代表拐点；细粒度燃烧与瞬时曲线在缩放 / 精确值模式返回。
 */

import type { ChartWindowData } from "./chartWindow";

export const OVERVIEW_SAMPLES_PER_SERIES = 64;

export interface OverviewSource {
  xValues: number[];
  /** 已转换为百分比的电池剩余电量 */
  batteryPercent: number[];
  power?: Array<number | null>;
  /** 已按同时间轴回填缺失日志的池功率 */
  pool?: number[];
  burn?: number[][];
}

type Values = readonly number[];

function firstExtreme(values: Values, maximum: boolean): number {
  let index = 0;
  for (let i = 1; i < values.length; i += 1) {
    const value = values[i];
    if (
      Number.isFinite(value) &&
      (maximum ? value > (values[index] ?? 0) : value < (values[index] ?? 0))
    ) {
      index = i;
    }
  }
  return index;
}

function normalized(values: Array<number | null>): number[] {
  const finite = values.filter((value): value is number =>
    Number.isFinite(value),
  );
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  const range = max - min || 1;
  return values.map((value) =>
    value == null || !Number.isFinite(value) ? 0 : (value - min) / range,
  );
}

/** 返回保序索引，而不是拟合新坐标。预算包括首、末两个点。 */
function selectLargeTriangleIndices(
  x: Values,
  values: Array<number | null>,
  budget: number,
): number[] {
  if (x.length <= budget) return x.map((_, i) => i);
  const y = normalized(values);
  const output: number[] = [0];
  const bucketWidth = (x.length - 2) / (budget - 2);
  const first = x[0] ?? 0;
  const xRange = (x[x.length - 1] ?? 0) - first || 1;
  const xNormalized = (index: number) => ((x[index] ?? 0) - first) / xRange;
  let anchor = 0;

  // 选当前桶中与上一点、下一桶均值形成最大面积的点，尽量保留拐点。
  for (let bucket = 0; bucket < budget - 2; bucket += 1) {
    const begin = Math.floor(bucket * bucketWidth) + 1;
    const end = Math.min(
      Math.floor((bucket + 1) * bucketWidth) + 1,
      x.length - 1,
    );
    const nextBegin = Math.floor((bucket + 1) * bucketWidth) + 1;
    const nextEnd = Math.min(
      Math.floor((bucket + 2) * bucketWidth) + 1,
      x.length,
    );
    let meanX = 0;
    let meanY = 0;
    for (let i = nextBegin; i < nextEnd; i += 1) {
      meanX += xNormalized(i);
      meanY += y[i] ?? 0;
    }
    const meanCount = Math.max(1, nextEnd - nextBegin);
    meanX /= meanCount;
    meanY /= meanCount;

    let best = begin;
    let bestArea = -1;
    for (let i = begin; i < end; i += 1) {
      const area = Math.abs(
        (xNormalized(anchor) - meanX) * ((y[i] ?? 0) - (y[anchor] ?? 0)) -
          (xNormalized(i) - xNormalized(anchor)) * (meanY - (y[anchor] ?? 0)),
      );
      if (area > bestArea) {
        best = i;
        bestArea = area;
      }
    }
    output.push(best);
    anchor = best;
  }
  output.push(x.length - 1);
  return output;
}

function addTransitions(
  indices: Set<number>,
  values: Values,
  normalize: (value: number) => number,
) {
  for (let i = 1; i < values.length; i += 1) {
    if (normalize(values[i] ?? 0) !== normalize(values[i - 1] ?? 0)) {
      indices.add(i - 1);
      indices.add(i);
    }
  }
}

/** 长窗口简化；较短点集原样返回。池与燃烧跳变另行保护。 */
export function selectOverviewIndices(
  source: OverviewSource,
  budget = OVERVIEW_SAMPLES_PER_SERIES,
): number[] {
  const {
    xValues: x,
    batteryPercent,
    power = [],
    pool = [],
    burn = [],
  } = source;
  const count = x.length;
  if (
    (power.length > 0 && power.length !== count) ||
    batteryPercent.length !== count ||
    (pool.length > 0 && pool.length !== count) ||
    burn.some((series) => series.length > 0 && series.length !== count)
  ) {
    throw new Error("chartOverview: inconsistent log lengths");
  }
  if (count === 0) return [];
  if (count <= 2 * budget) return x.map((_, i) => i);

  const indices = new Set<number>([0, count - 1]);
  // 显式保护电网关键拐点；不把丢掉最低电量当作可接受的视觉简化。
  indices.add(firstExtreme(batteryPercent, false));
  const representative = selectLargeTriangleIndices(x, batteryPercent, budget);
  for (const index of representative) indices.add(index);
  if (power.length > 0) {
    for (const index of selectLargeTriangleIndices(x, power, budget)) {
      indices.add(index);
    }
    indices.add(
      firstExtreme(
        power.map((value) => value ?? 0),
        true,
      ),
    );
    indices.add(
      firstExtreme(
        power.map((value) => value ?? 0),
        false,
      ),
    );
  }
  for (const series of burn) {
    if (series.length > 0) {
      addTransitions(indices, series, (value) => (value > 0 ? 1 : 0));
    }
  }
  if (pool.length > 0) addTransitions(indices, pool, (value) => value);
  return [...indices].sort((a, b) => a - b);
}

export interface TimeOverviewInput {
  /** 当前记录的完整周期；未知 / 非正数时不套用均值近似 */
  period: number;
  /** 这一段周期的主功率日志；缺省值只代表缺失，不默认是 0W */
  power: Array<number | null>;
  /** 已有池日志，或由现有 poolSegments 按原采样间隔生成的日志 */
  pool?: Array<number | null>;
  frame: ChartWindowData;
  batteryCapacity?: number;
  /** 时间概览且未缩放、非精确值时才启用。周期档及详细模式必须传 false */
  enabled: boolean;
}

export interface TimeOverviewSeries
  extends Pick<ChartWindowData, "powerData" | "poolData" | "burnStateData"> {
  indices: number[];
}

function finiteMean(values: Array<number | null> | undefined): number | null {
  if (!values) return null;
  let sum = 0;
  let count = 0;
  for (const value of values) {
    if (value !== null && Number.isFinite(value)) {
      sum += value;
      count += 1;
    }
  }
  return count > 0 ? sum / count : null;
}

/**
 * 均值概览：值来自现有周期日志，而不是重新仿真或补造未知时间段。
 * 原始燃烧短线不在此层重画；放大 / 精确值仍由调用方返回原详细数据。
 */
export function buildTimeOverview(
  input: TimeOverviewInput,
): TimeOverviewSeries {
  const { period, power, pool, frame, enabled } = input;
  if (frame.xValues.length === 0) {
    return {
      powerData: frame.powerData,
      poolData: frame.poolData,
      burnStateData: frame.burnStateData,
      indices: [],
    };
  }
  if (!enabled || !Number.isFinite(period) || period <= 0) {
    return {
      powerData: frame.powerData,
      poolData: frame.poolData,
      burnStateData: frame.burnStateData,
      indices: [...frame.xValues],
    };
  }

  const powerMean = finiteMean(power);
  const poolMean = finiteMean(pool);
  const powerData =
    powerMean === null ? frame.powerData : frame.xValues.map(() => powerMean);
  const poolData =
    poolMean === null ? frame.poolData : frame.xValues.map(() => poolMean);

  // 电量仍取真实观测值，只对功率层做经用户确认的周期均值近似。
  const batteryPercent = frame.batteryData.map((energy) => {
    const capacity = input.batteryCapacity || 100000;
    return Math.min(100, Math.max(0, (energy / capacity) * 100));
  });
  const indices = selectOverviewIndices({
    xValues: frame.xValues,
    batteryPercent,
    power: powerData,
    pool: poolData,
    // 概览明确省略细粒度燃烧脉冲，避免以长间隔伪造真实燃烧时长。
    burn: [],
  });
  return { powerData, poolData, burnStateData: [], indices };
}
