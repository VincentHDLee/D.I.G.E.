/**
 * 时间窗口概览的点集简化：只用真实索引做形状保留采样，不插值、不造新值。
 * LTTB（最大三角形面积）每类先选代表拐点，再合并真正的低谷和脉冲边界。
 */

export const OVERVIEW_SAMPLES_PER_SERIES = 64;

export interface OverviewSource {
  xValues: number[];
  /** 已转换为百分比的电池功耗曲线 */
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
