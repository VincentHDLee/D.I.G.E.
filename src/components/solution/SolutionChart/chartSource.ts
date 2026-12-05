/**
 * 图表数据源的重采样（一句话定位：把方案日志整理成「等间隔、点数可控」的一份序列，
 * 供 `buildChartWindow` 再做周期平铺或时间窗口裁切）。
 *
 * 为什么单独拆：这段是 120 行的纯变换（选精确/粗日志 → 单点补齐 → 4s 重采样 →
 * 超 1000 点压缩），输入只有方案与一个布尔开关。原来被 `useMemo` 包在组件里，
 * 既没法单测，也看不出「精确值」到底换了哪几条日志。
 */

import type { PeriodicChartSeries } from "../../../utils/chartWindow";
import { resolveLogSecondsPerPoint } from "../../../utils/poolChartSegments";

/** 重采样目标间隔（秒）：非精确模式下把日志拉到 4 秒一点 */
const TARGET_SECONDS_PER_POINT = 4;
/** 单条曲线最多点数，超过就等步长抽稀 */
const MAX_CHART_POINTS = 1000;

/** 图表只读方案里的这几条日志与周期，不传整个 `SolutionResult` */
export interface ChartSourceSolution {
  batteryLog?: number[];
  powerLog?: number[];
  burnStateLog?: number[][];
  preciseBatteryLog?: number[];
  precisePowerLog?: number[];
  preciseBurnStateLog?: number[][];
  poolPowerLog?: number[];
  period?: number;
  /** 每个日志点代表的秒数（仿真 sampleStep） */
  logSecondsPerPoint?: number;
}

/**
 * 选源：精确值优先用 `precise*` 日志，缺失时回落粗日志。
 * 单点日志（纯常驻方案）会被复制成两点，否则画不出水平线。
 */
function pickLogs(
  solution: ChartSourceSolution | undefined,
  preciseValues: boolean,
) {
  const sourceBatteryLog = preciseValues
    ? solution?.preciseBatteryLog || solution?.batteryLog
    : solution?.batteryLog;
  const sourcePowerLog = preciseValues
    ? solution?.precisePowerLog || solution?.powerLog
    : solution?.powerLog;
  const sourceBurnStateLog = preciseValues
    ? solution?.preciseBurnStateLog || solution?.burnStateLog
    : solution?.burnStateLog;

  let batteryData = sourceBatteryLog ? [...sourceBatteryLog] : [];
  let powerData = sourcePowerLog ? [...sourcePowerLog] : [];
  let poolData = Array.isArray(solution?.poolPowerLog)
    ? [...(solution?.poolPowerLog as number[])]
    : [];
  let burnStateData = sourceBurnStateLog
    ? sourceBurnStateLog.map((series) => [...series])
    : [];

  if (batteryData.length === 1) {
    const batteryValue = batteryData[0] ?? 0;
    const powerValue = powerData[0] ?? 0;
    const poolValue = poolData[0] ?? 0;
    if (poolData.length === 1) poolData = [poolValue, poolValue];
    batteryData = [batteryValue, batteryValue];
    powerData = [powerValue, powerValue];
    burnStateData = burnStateData.map((series) => {
      const state = series[0] ?? 0;
      return [state, state];
    });
  }

  return { batteryData, powerData, poolData, burnStateData };
}

/**
 * 生成统一步长的图表数据源。
 *  ① 精确模式按仿真 sampleStep 采样，不能把下标当秒；
 *  ② 非精确模式线性插值到 4 秒一点（功率/燃烧取最近点，电量取插值）；
 *  ③ 超过 1000 点按等步长抽稀，并把 `secondsPerPoint` 同步放大。
 */
export function buildChartSource(
  solution: ChartSourceSolution | undefined,
  preciseValues: boolean,
): PeriodicChartSeries {
  const picked = pickLogs(solution, preciseValues);
  let batteryData = picked.batteryData;
  let powerData = picked.powerData;
  let poolData = picked.poolData;
  let burnStateData = picked.burnStateData;

  const rawBatteryData = batteryData;
  const rawPowerData = powerData;
  const rawBurnStateData = burnStateData;
  const rawPointCount = rawBatteryData.length;
  const rawPeriod = Math.max(0, solution?.period ?? 0);
  const usingPreciseSource =
    preciseValues && Array.isArray(solution?.preciseBatteryLog);
  const logSecondsPerPoint = resolveLogSecondsPerPoint(solution);
  const rawSecondsPerPoint = usingPreciseSource
    ? logSecondsPerPoint
    : rawPeriod > 0 && rawPointCount > 1
      ? rawPeriod / (rawPointCount - 1)
      : logSecondsPerPoint;

  let secondsPerPoint = rawSecondsPerPoint;

  if (!preciseValues && rawPeriod > 0 && rawPointCount > 1) {
    const sampleCount = Math.floor(rawPeriod / TARGET_SECONDS_PER_POINT) + 1;
    const lastRawIndex = rawPointCount - 1;
    const getNearestRawIndex = (tSec: number) => {
      const rawPos = tSec / rawSecondsPerPoint;
      return Math.max(0, Math.min(lastRawIndex, Math.round(rawPos)));
    };
    const sampleLinear = (arr: number[], tSec: number) => {
      const rawPos = tSec / rawSecondsPerPoint;
      const i0 = Math.max(0, Math.min(lastRawIndex, Math.floor(rawPos)));
      const i1 = Math.max(0, Math.min(lastRawIndex, i0 + 1));
      const ratio = Math.max(0, Math.min(1, rawPos - i0));
      const v0 = arr[i0] ?? 0;
      const v1 = arr[i1] ?? v0;
      return v0 + (v1 - v0) * ratio;
    };

    batteryData = Array.from({ length: sampleCount }, (_, sampleIdx) => {
      const tSec = sampleIdx * TARGET_SECONDS_PER_POINT;
      return sampleLinear(rawBatteryData, tSec);
    });

    powerData = Array.from({ length: sampleCount }, (_, sampleIdx) => {
      const tSec = sampleIdx * TARGET_SECONDS_PER_POINT;
      const i = getNearestRawIndex(tSec);
      return rawPowerData[i] ?? 0;
    });

    if (poolData.length > 0) {
      const rawPoolData = poolData;
      poolData = Array.from({ length: sampleCount }, (_, sampleIdx) => {
        const tSec = sampleIdx * TARGET_SECONDS_PER_POINT;
        const i = getNearestRawIndex(tSec);
        return rawPoolData[i] ?? 0;
      });
    }

    burnStateData = rawBurnStateData.map((series) =>
      Array.from({ length: sampleCount }, (_, sampleIdx) => {
        const tSec = sampleIdx * TARGET_SECONDS_PER_POINT;
        const i = getNearestRawIndex(tSec);
        return series[i] ?? 0;
      }),
    );

    secondsPerPoint = TARGET_SECONDS_PER_POINT;
  }

  if (!preciseValues && batteryData.length > MAX_CHART_POINTS) {
    const compactStep = Math.ceil(batteryData.length / MAX_CHART_POINTS);
    const lastIndex = batteryData.length - 1;
    const keepCompact = (_: unknown, i: number) =>
      i % compactStep === 0 || i === lastIndex;
    batteryData = batteryData.filter(keepCompact);
    powerData = powerData.filter(keepCompact);
    if (poolData.length > 0) poolData = poolData.filter(keepCompact);
    burnStateData = burnStateData.map((series) => series.filter(keepCompact));
    secondsPerPoint *= compactStep;
  }

  return {
    battery: batteryData,
    power: powerData,
    ...(poolData.length > 0 ? { pool: poolData } : {}),
    burn: burnStateData,
    period: rawPeriod,
    secondsPerPoint,
  };
}
