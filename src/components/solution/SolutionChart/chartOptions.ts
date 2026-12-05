/**
 * 图表配置构造（一句话定位：把轴、图例、tooltip 与主题色折成 Chart.js 的 `options`）。
 *
 * 为什么单独拆：这段近 140 行全是静态配置，只有主题色、文案与两条时间格式化函数是变量。
 * 拆出来后 `SolutionChart` 不再需要知道刻度回调长什么样，改样式也不必读组件逻辑。
 */

import type { ChartOptions } from "chart.js";
import { CHART_FONT_FAMILY } from "./chartSetup";

export interface BuildChartOptionsOptions {
  /** 浅色主题 */
  isLight: boolean;
  /** 隐藏 hover 细节：tooltip 改为就近命中且不跟随索引 */
  hideHoverDetails: boolean;
  t: (key: string, vars?: Record<string, string | number>) => string;
  /** 点下标 → 秒（含时间窗口偏移） */
  toSeconds: (value: number) => number;
  /** 秒 → 展示用时间串（周期窗口的负时间显示为 -mm:ss） */
  formatChartTime: (seconds: number) => string;
  /** 当前 x 轴可视窗口（点下标） */
  renderRange: { min: number; max: number };
  /** 燃烧状态线条数，决定 y2 轴上限 */
  burnSeriesCount: number;
  /** y 轴（功率）刻度与轴标题的颜色，与功率曲线同色 */
  powerLineColor: string;
  /** y1 轴（电量）标题的颜色，与电量曲线同色 */
  batteryLineColor: string;
}

/** 构造完整的 Chart.js 配置 */
export function buildChartOptions({
  isLight,
  hideHoverDetails,
  t,
  toSeconds,
  formatChartTime,
  renderRange,
  burnSeriesCount,
  powerLineColor,
  batteryLineColor,
}: BuildChartOptionsOptions): ChartOptions<"line"> {
  const gridColor = isLight ? "#E5E7EB" : "#1A1A1A";
  const tickColor = isLight ? "#4B5563" : "#888888";
  const legendColor = isLight ? "#4B5563" : "#666666";

  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false as const,
    interaction: {
      mode: (hideHoverDetails ? "nearest" : "index") as "nearest" | "index",
      intersect: hideHoverDetails,
    },
    plugins: {
      legend: {
        display: true,
        position: "top" as const,
        align: "start" as const,
        labels: {
          color: legendColor,
          font: { family: CHART_FONT_FAMILY, size: 12 },
          boxWidth: 12,
          boxHeight: 12,
          padding: 10,
        },
      },
      tooltip: {
        enabled: !hideHoverDetails,
        backgroundColor: isLight
          ? "rgba(255, 255, 255, 0.95)"
          : "rgba(17, 17, 17, 0.95)",
        titleColor: isLight ? "#09090B" : "#FFFFFF",
        bodyColor: isLight ? "#52525B" : "#CCCCCC",
        borderColor: isLight ? "#E2E4E8" : "#2A2A2A",
        borderWidth: 1,
        titleFont: { family: CHART_FONT_FAMILY, size: 12 },
        bodyFont: { family: CHART_FONT_FAMILY, size: 12 },
        callbacks: {
          title: ((items: unknown[]) => {
            if (!items || items.length === 0) return "";
            const first = items[0] as { parsed?: { x?: number | null } };
            const x = Number(first?.parsed?.x ?? 0);
            return formatChartTime(toSeconds(x));
          }) as (this: unknown, items: unknown[]) => string,
          label: ((context: {
            dataset: { label?: string; yAxisID?: string };
            parsed?: { y?: number | null };
          }) => {
            const label = context.dataset.label || "";
            const value = context.parsed?.y;
            if (context.dataset.yAxisID === "y1") {
              return `${label}: ${Number(value).toFixed(1)}%`;
            }
            if (context.dataset.yAxisID === "y2") {
              return value
                ? `${label}: ${t("stateOn")}`
                : `${label}: ${t("stateOff")}`;
            }
            return `${label}: ${Math.round(Number(value) || 0)}w`;
          }) as (this: unknown, context: unknown) => string,
        },
      },
    },
    scales: {
      x: {
        type: "linear" as const,
        display: true,
        min: renderRange.min,
        max: renderRange.max,
        grid: { color: gridColor },
        ticks: {
          color: tickColor,
          font: { family: CHART_FONT_FAMILY, size: 11 },
          maxTicksLimit: 6,
          callback: (value: string | number) =>
            formatChartTime(toSeconds(Number(value))),
        },
      },
      y: {
        type: "linear" as const,
        display: true,
        position: "left" as const,
        grid: { color: gridColor },
        ticks: {
          color: powerLineColor,
          font: { family: CHART_FONT_FAMILY, size: 12 },
          maxTicksLimit: 5,
        },
        title: {
          display: true,
          text: `${t("powerAxis")} (w)`,
          color: powerLineColor,
          font: { family: CHART_FONT_FAMILY, size: 12 },
        },
        min: 0,
      },
      y1: {
        type: "linear" as const,
        display: true,
        position: "right" as const,
        grid: { drawOnChartArea: false },
        ticks: {
          color: tickColor,
          font: { family: CHART_FONT_FAMILY, size: 12 },
          callback: (value: number) => `${value}%`,
          maxTicksLimit: 5,
        },
        title: {
          display: true,
          text: `${t("batteryAxis")} (%)`,
          color: batteryLineColor,
          font: { family: CHART_FONT_FAMILY, size: 12 },
        },
        min: 0,
        max: 100,
      },
      y2: {
        type: "linear" as const,
        display: false,
        position: "right" as const,
        offset: true,
        grid: { drawOnChartArea: false },
        ticks: { display: false },
        title: { display: false },
        min: 0,
        max: Math.max(1, burnSeriesCount + 0.5),
      },
    },
  } as ChartOptions<"line">;
}
