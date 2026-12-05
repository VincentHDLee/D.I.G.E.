/**
 * 周期 / 时间窗口图表 —— 公共入口（一句话定位：把方案日志画成可缩放的电量 / 功率曲线，
 * 组件本身只做编排与绑定）。
 *
 * 拆分后的四块（2026-12-05，原 852 行单文件）：
 *  ① `chartSource`：日志重采样（选精确/粗日志、4s 重采样、超 1000 点抽稀）
 *  ② `chartDatasets` / `chartOptions`：Chart.js 数据与配置构造
 *  ③ `useChartViewport`：缩放拖动、可视窗口与复位
 *  ④ `chartSetup`：Chart.js 注册、画布底色插件与字体常量
 *
 * 对外仍是 `components/solution/SolutionChart` 这个路径，`ChartSection` 的导入无需改动。
 */

import { useCallback, useEffect, useMemo } from "react";
import { Line } from "react-chartjs-2";
import { useI18n } from "../../../i18n";
import {
  buildChartWindow,
  type ChartDisplayMode,
  type ChartTimeWindowSeconds,
} from "../../../utils/chartWindow";
import { formatTime } from "../../../utils/constants";
import type { PoolSegments } from "../../../utils/poolChartSegments";
import { useTheme } from "../../../utils/useTheme";
import { buildChartDatasets, type ChartPalette } from "./chartDatasets";
import { buildChartOptions } from "./chartOptions";
import { CHART_CANVAS_BG_DARK, CHART_CANVAS_BG_LIGHT } from "./chartSetup";
import { buildChartSource, type ChartSourceSolution } from "./chartSource";
import { useChartViewport } from "./useChartViewport";

export type {
  PoolSegment,
  PoolSegments,
} from "../../../utils/poolChartSegments";

export interface SolutionChartProps {
  solution?: ChartSourceSolution;
  targetPower: number;
  minBatteryThreshold?: number;
  batteryCapacity?: number;
  hideHoverDetails?: boolean;
  preciseValues?: boolean;
  /** 自定义震荡热能池的分段功率：常驻部分恒定，震荡部分按周期起伏 */
  poolSegments?: PoolSegments;
  /** 周期展开（默认）或从 t=0 的时间窗口 */
  displayMode?: ChartDisplayMode;
  /** 时间档的窗口秒数；mode=cycle 时不使用 */
  windowSeconds?: ChartTimeWindowSeconds;
}

/**
 * 周期 / 时间窗口图表。
 *
 * 这一层只做编排与绑定，四块实现各自成模块：
 *  ① 数据重采样 `chartSource.ts`（选精确/粗日志、4s 重采样、超 1000 点抽稀）
 *  ② 窗口平铺与裁切 `utils/chartWindow.ts`（既有纯函数，未改）
 *  ③ 数据集与配置构造 `chartDatasets.ts` / `chartOptions.ts`
 *  ④ 缩放拖动与可视窗口 `useChartViewport`，Chart.js 注册与画布底色 `chartSetup.ts`
 *
 * `data` 不再包 `useMemo`：原来的依赖里有每渲染新建的数组，缓存从不命中，
 * 直接计算与之前等价；`options` 的依赖是稳定的标量，仍保留缓存。
 */
export default function SolutionChart({
  solution,
  targetPower,
  minBatteryThreshold,
  batteryCapacity,
  hideHoverDetails = false,
  preciseValues = false,
  poolSegments,
  displayMode = "cycle",
  windowSeconds = 600,
}: SolutionChartProps) {
  const { t } = useI18n();
  const { isLight } = useTheme();
  const sourcePeriod = solution?.period ?? 0;

  const source = useMemo(
    () => buildChartSource(solution, preciseValues),
    [solution, preciseValues],
  );

  const {
    batteryData,
    powerData,
    poolData,
    burnStateData,
    xValues,
    secondsPerPoint,
    maxX,
    minVisibleSpanPoints,
    timeOffsetSeconds,
  } = useMemo(
    () => buildChartWindow(source, displayMode, windowSeconds),
    [source, displayMode, windowSeconds],
  );

  const hasData = !!(solution && batteryData.length > 0);
  const formatChartTime = useCallback(
    (seconds: number) =>
      displayMode === "cycle" && seconds < 0
        ? `-${formatTime(Math.abs(seconds))}`
        : formatTime(Math.max(0, seconds)),
    [displayMode],
  );

  const viewResetKey = useMemo(
    () => ({ mode: displayMode, windowSeconds, period: sourcePeriod }),
    [displayMode, windowSeconds, sourcePeriod],
  );

  const { chartRef, renderRange, toSeconds } = useChartViewport({
    maxX,
    minVisibleSpanPoints,
    secondsPerPoint,
    timeOffsetSeconds,
    viewResetKey,
  });

  const powerLineColor = isLight ? "#D97706" : "#d4ff00";
  const poolLineColor = isLight ? "#B45309" : "#ffd60a";
  const batteryLineColor = isLight ? "#0891B2" : "#4ecdc4";
  const targetLineColor = isLight ? "#DC2626" : "#ff6b6b";
  const chartCanvasBg = isLight ? CHART_CANVAS_BG_LIGHT : CHART_CANVAS_BG_DARK;
  const palette: ChartPalette = {
    powerLine: powerLineColor,
    powerFill: isLight ? "rgba(217, 119, 6, 0.08)" : "rgba(212, 255, 0, 0.05)",
    poolLine: poolLineColor,
    targetLine: targetLineColor,
    batteryLine: batteryLineColor,
    batteryFill: isLight
      ? "rgba(8, 145, 178, 0.08)"
      : "rgba(78, 205, 196, 0.05)",
    minBatteryLine: isLight ? "#B45309" : "#ffd166",
    burnLine: isLight ? "#C2410C" : "#ff9f43",
    burnFill: isLight ? "rgba(194, 65, 12, 0.12)" : "rgba(255, 159, 67, 0.15)",
  };

  const { data, burnSeriesCount } = buildChartDatasets({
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
  });

  // 解构两个端点：`renderRange` 是每渲染新建的对象，直接进依赖会让缓存永不命中
  const rangeMin = renderRange.min;
  const rangeMax = renderRange.max;
  const options = useMemo(
    () =>
      buildChartOptions({
        isLight,
        hideHoverDetails,
        t,
        toSeconds,
        formatChartTime,
        renderRange: { min: rangeMin, max: rangeMax },
        burnSeriesCount,
        powerLineColor,
        batteryLineColor,
      }),
    [
      isLight,
      hideHoverDetails,
      t,
      toSeconds,
      formatChartTime,
      rangeMin,
      rangeMax,
      burnSeriesCount,
      powerLineColor,
      batteryLineColor,
    ],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: Chart.js 是命令式实例，依赖只用于触发主题/数据变更后的重绘
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.update("none");
  }, [isLight, data, options]);

  if (!hasData) {
    return (
      <div
        className="h-56 sm:h-72 flex items-center justify-center text-endfield-text text-sm notranslate"
        translate="no"
      >
        {t("noChartData")}
      </div>
    );
  }

  return (
    <div
      className="h-56 sm:h-72 notranslate"
      translate="no"
      style={{ backgroundColor: "var(--ef-chart-canvas)" }}
    >
      <Line
        key={isLight ? "light" : "dark"}
        ref={chartRef}
        data={data}
        options={options}
        style={{ backgroundColor: chartCanvasBg }}
      />
    </div>
  );
}
