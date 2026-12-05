/**
 * Chart.js 一次性初始化（一句话定位：注册图表组件、画布背景插件与字体常量，
 * 全局只执行一次）。
 *
 * 为什么单独拆：注册是**副作用**，必须在任何图表渲染前跑完；原来它和组件逻辑混在
 * 一个文件里，谁先 import 谁就顺带注册。单独成模块后，入口与配置构造都从这里取常量，
 * 注册顺序只由 import 决定，不再依赖组件文件被求值的时机。
 */

import {
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  type Plugin,
  PointElement,
  Title,
  Tooltip,
} from "chart.js";

/** 深色 / 浅色主题下的画布底色（`--ef-chart-canvas` 取不到时的兜底） */
export const CHART_CANVAS_BG_DARK = "#111111";
export const CHART_CANVAS_BG_LIGHT = "#F8FAFC";

/** 图表统一字体，轴刻度、图例与 tooltip 都读它 */
export const CHART_FONT_FAMILY = "Frex Sans GB VF";

/** 画布底色：优先读 CSS 变量，其次看 `light` class，最后按深色兜底 */
export function resolveChartCanvasBg(): string {
  if (typeof document === "undefined") return CHART_CANVAS_BG_DARK;
  const token = getComputedStyle(document.documentElement)
    .getPropertyValue("--ef-chart-canvas")
    .trim();
  if (token) return token;
  return document.documentElement.classList.contains("light")
    ? CHART_CANVAS_BG_LIGHT
    : CHART_CANVAS_BG_DARK;
}

/**
 * 画布背景插件：Chart.js 的 canvas 默认透明，导出 PNG 时会变黑底，
 * 所以每帧在 `beforeDraw` 里先铺一层主题底色。
 */
export const chartBackgroundPlugin: Plugin<"line"> = {
  id: "digeChartBackground",
  beforeDraw(chart) {
    const { ctx } = chart;
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = resolveChartCanvasBg();
    ctx.fillRect(0, 0, chart.width, chart.height);
    ctx.restore();
  },
};

ChartJS.register(
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  chartBackgroundPlugin,
);
