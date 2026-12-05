/**
 * 图表数据集构造（一句话定位：把窗口数据 + 阈值 + 配色折成 Chart.js 的 `datasets`）。
 *
 * 为什么单独拆：6 组 dataset（功率 / 池功率 / 目标线 / 电量 / 最低电量阈值 / 燃烧状态）
 * 全是纯拼装，原来混在组件里 100 多行；拆出来后配色由调用方按主题给一次，
 * 这套函数本身不读主题、不读 React。
 */

import type { ChartData } from "chart.js";
import {
  type PoolSegments,
  poolAverageWatt,
  poolWattAt,
} from "../../../utils/poolChartSegments";

/** 一整套主题配色（浅色/深色由调用方决定，这里只消费） */
export interface ChartPalette {
  powerLine: string;
  powerFill: string;
  poolLine: string;
  targetLine: string;
  batteryLine: string;
  batteryFill: string;
  minBatteryLine: string;
  burnLine: string;
  burnFill: string;
}

export interface BuildChartDatasetsOptions {
  t: (key: string, vars?: Record<string, string | number>) => string;
  /** 点下标（Chart.js 的 x 轴值） */
  xValues: number[];
  powerData: number[];
  batteryData: number[];
  /** 池功率日志；缺省时按 `poolSegments` 逐点取曲线 */
  poolData?: number[];
  burnStateData: number[][];
  /** 电池容量（J）；非法值按 100000 处理 */
  batteryCapacity?: number;
  targetPower: number;
  /** 最低电量阈值（%）；非有限值表示不画这条线 */
  minBatteryThreshold?: number;
  poolSegments?: PoolSegments;
  /** 点下标 → 秒（含时间窗口偏移），池曲线取样要用 */
  toSeconds: (value: number) => number;
  palette: ChartPalette;
}

export interface ChartDatasetBuild {
  data: ChartData<"line">;
  /** 实际画了几条燃烧状态线，y2 轴上限要用 */
  burnSeriesCount: number;
}

/** 构造全部 dataset；顺序即图例顺序，不要随意调整 */
export function buildChartDatasets({
  t,
  xValues,
  powerData,
  batteryData,
  poolData,
  burnStateData,
  batteryCapacity,
  targetPower,
  minBatteryThreshold,
  poolSegments,
  toSeconds,
  palette,
}: BuildChartDatasetsOptions): ChartDatasetBuild {
  const batteryPercent = batteryData.map((v) =>
    Math.min(100, Math.max(0, (v / (batteryCapacity || 100000)) * 100)),
  );
  const powerPoints = xValues.map((x, i) => ({ x, y: powerData[i] ?? null }));
  const targetPoints = xValues.map((x) => ({ x, y: targetPower }));
  const batteryPoints = xValues.map((x, i) => ({ x, y: batteryPercent[i] }));
  const minBatteryThresholdValue = Number.isFinite(minBatteryThreshold)
    ? Math.min(100, Math.max(0, Number(minBatteryThreshold)))
    : null;
  const minBatteryThresholdPoints =
    minBatteryThresholdValue === null
      ? []
      : xValues.map((x) => ({ x, y: minBatteryThresholdValue }));
  const minBatteryThresholdLabel =
    minBatteryThresholdValue === null
      ? t("minBatteryPercent")
      : `${t("minBatteryPercent")} (${minBatteryThresholdValue.toFixed(0)}%)`;
  // 图例/标题判断用平均功率；折线亮灯段用瞬时功率 poolWattAt（都来自 poolPowerForRate 口径）
  const poolTotalWatt = poolAverageWatt(poolSegments);
  const poolWattAtSeconds = (seconds: number) =>
    poolWattAt(poolSegments, seconds);

  const burnStateDatasets = burnStateData.map((series, idx) => ({
    label: `${t("branch")} ${idx + 1} ${t("burnStateShort")}`,
    data: xValues.map((x, i) => ({ x, y: series[i] > 0 ? idx + 1 : null })),
    borderColor: palette.burnLine,
    backgroundColor: palette.burnFill,
    borderWidth: 2,
    pointRadius: 0,
    fill: false,
    stepped: true,
    spanGaps: false,
    yAxisID: "y2",
  }));

  const data: ChartData<"line"> = {
    datasets: [
      {
        label: t("currentPower"),
        data: powerPoints,
        borderColor: palette.powerLine,
        backgroundColor: palette.powerFill,
        borderWidth: 1.5,
        pointRadius: 0,
        fill: true,
        tension: 0.1,
        yAxisID: "y",
      },
      ...(poolTotalWatt > 0
        ? [
            {
              label: t("oscPoolPowerLine"),
              data: xValues.map((x, i) => ({
                x,
                y: poolData?.[i] ?? poolWattAtSeconds(toSeconds(i)),
              })),
              borderColor: palette.poolLine,
              borderWidth: 1.2,
              borderDash: [2, 3],
              pointRadius: 0,
              fill: false,
              stepped: true,
              yAxisID: "y",
            },
          ]
        : []),
      {
        label: t("targetPowerLine"),
        data: targetPoints,
        borderColor: palette.targetLine,
        borderWidth: 1,
        borderDash: [4, 4],
        pointRadius: 0,
        fill: false,
        yAxisID: "y",
      },
      {
        label: t("batteryLevel"),
        data: batteryPoints,
        borderColor: palette.batteryLine,
        backgroundColor: palette.batteryFill,
        borderWidth: 1.5,
        pointRadius: 0,
        fill: true,
        tension: 0.1,
        yAxisID: "y1",
      },
      ...(minBatteryThresholdValue === null
        ? []
        : [
            {
              label: minBatteryThresholdLabel,
              data: minBatteryThresholdPoints,
              borderColor: palette.minBatteryLine,
              borderWidth: 1,
              borderDash: [6, 4],
              pointRadius: 0,
              fill: false,
              yAxisID: "y1",
            },
          ]),
      ...burnStateDatasets,
    ],
  };

  return { data, burnSeriesCount: burnStateDatasets.length };
}
