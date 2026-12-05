/**
 * 图表的可视窗口与手势交互（一句话定位：缩放、拖动、双击范围的钳制，以及
 * 模式/窗口/周期变化时复位缩放，全部收进一个 hook）。
 *
 * 为什么单独拆：这部分是 200 行的命令式 DOM + Chart.js 操作，和「画什么数据」无关。
 * 它只需要五个标量输入（全域右端、最小跨度、每点秒数、时间偏移、复位键），
 * 对外给出渲染窗口与三个下标换算函数。
 *
 * 注意：`zoomRangeRef` 在渲染期被读取（沿用拆分前的写法），因此缩放值变化不会触发
 * 额外渲染，只靠 Chart.js 的 `update("none")` 生效。
 */

import { useCallback, useEffect, useRef } from "react";
import type { Line } from "react-chartjs-2";
import type {
  ChartDisplayMode,
  ChartTimeWindowSeconds,
} from "../../../utils/chartWindow";

/** Chart.js 实例（react-chartjs-2 的 ref 指向它） */
type ChartInstance = React.ComponentRef<typeof Line>;

/** 复位键：三者任一变化就把缩放拉回全域 */
export interface ChartViewResetKey {
  mode: ChartDisplayMode;
  windowSeconds: ChartTimeWindowSeconds;
  period: number;
}

export interface UseChartViewportOptions {
  /** 全域右端（点下标） */
  maxX: number;
  /** 允许的最小可见跨度（点） */
  minVisibleSpanPoints: number;
  /** 每个点代表的秒数 */
  secondsPerPoint: number;
  /** 时间窗口的时间偏移（周期档为负） */
  timeOffsetSeconds: number;
  viewResetKey: ChartViewResetKey;
}

export interface ChartViewport {
  /** 交给 `<Line ref>` 的实例引用 */
  chartRef: React.RefObject<ChartInstance | null>;
  /** 当前渲染窗口（点下标） */
  renderRange: { min: number; max: number };
  /** 点下标 → 秒 */
  toSeconds: (value: number) => number;
  /** 秒 → 点下标 */
  toIndex: (value: number) => number;
  /** 把区间夹回全域并按最小跨度居中 */
  clampRange: (
    min: number,
    max: number,
    minSpanOverride?: number | null,
  ) => { min: number; max: number };
  /** 是否等于全域 */
  isFullRange: (range: { min: number; max: number }) => boolean;
}

export function useChartViewport({
  maxX,
  minVisibleSpanPoints,
  secondsPerPoint,
  timeOffsetSeconds,
  viewResetKey,
}: UseChartViewportOptions): ChartViewport {
  const chartRef = useRef<ChartInstance | null>(null);
  const interactionRef = useRef({
    dragging: false,
    lastClientX: 0,
    pinchDistance: 0,
  });
  const zoomRangeRef = useRef({
    min: 0,
    max: 0,
    isCustom: false,
  });

  const toSeconds = useCallback(
    (value: number) => timeOffsetSeconds + value * secondsPerPoint,
    [secondsPerPoint, timeOffsetSeconds],
  );
  const toIndex = useCallback(
    (value: number) => (secondsPerPoint > 0 ? value / secondsPerPoint : 0),
    [secondsPerPoint],
  );
  const clampRange = useCallback(
    (min: number, max: number, minSpanOverride: number | null = null) => {
      const fullMin = 0;
      const fullMax = maxX;
      const fullSpan = fullMax - fullMin;
      let nextMin = min;
      let nextMax = max;
      let span = nextMax - nextMin;

      const minSpan = Number.isFinite(minSpanOverride)
        ? Math.max(0, minSpanOverride ?? 0)
        : Math.min(minVisibleSpanPoints, fullSpan || 1);

      if (span < minSpan) {
        span = minSpan;
        const center = (nextMin + nextMax) / 2;
        nextMin = center - span / 2;
        nextMax = center + span / 2;
      }

      if (nextMin < fullMin) {
        nextMax += fullMin - nextMin;
        nextMin = fullMin;
      }
      if (nextMax > fullMax) {
        nextMin -= nextMax - fullMax;
        nextMax = fullMax;
      }

      if (fullSpan <= 0) return { min: fullMin, max: fullMax };
      return {
        min: Math.max(fullMin, nextMin),
        max: Math.min(fullMax, nextMax),
      };
    },
    [maxX, minVisibleSpanPoints],
  );
  const isFullRange = useCallback(
    (range: { min: number; max: number }) =>
      Math.abs(range.min) < 1e-3 && Math.abs(range.max - maxX) < 1e-3,
    [maxX],
  );

  const storedSpanPoints = zoomRangeRef.current.isCustom
    ? Math.max(
        0,
        toIndex(zoomRangeRef.current.max) - toIndex(zoomRangeRef.current.min),
      )
    : null;
  const renderRange = zoomRangeRef.current.isCustom
    ? clampRange(
        toIndex(zoomRangeRef.current.min),
        toIndex(zoomRangeRef.current.max),
        storedSpanPoints,
      )
    : { min: 0, max: maxX };

  const previousViewKeyRef = useRef(viewResetKey);

  // 只有模式、窗口或周期改变时才复位缩放；精确值与主题切换保留用户选择。
  useEffect(() => {
    if (previousViewKeyRef.current !== viewResetKey) {
      previousViewKeyRef.current = viewResetKey;
      zoomRangeRef.current.isCustom = false;
    }
  }, [viewResetKey]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    const xOptions = chart.options?.scales?.x;
    if (!xOptions) return;

    const stored = zoomRangeRef.current;
    const storedSpan = stored.isCustom
      ? Math.max(0, toIndex(stored.max) - toIndex(stored.min))
      : null;
    const next = stored.isCustom
      ? clampRange(toIndex(stored.min), toIndex(stored.max), storedSpan)
      : clampRange(0, maxX);
    const full = isFullRange(next);
    zoomRangeRef.current = {
      min: toSeconds(next.min),
      max: toSeconds(next.max),
      isCustom: stored.isCustom ? !full : false,
    };
    xOptions.min = next.min;
    xOptions.max = next.max;
    chart.update("none");
  }, [maxX, clampRange, isFullRange, toIndex, toSeconds]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || maxX <= 0) return undefined;

    const canvas = chart.canvas;
    canvas.style.touchAction = "none";

    const getCurrentRange = () => {
      const xScale = chart.scales.x;
      const min = Number.isFinite(xScale?.min) ? xScale.min : 0;
      const max = Number.isFinite(xScale?.max) ? xScale.max : maxX;
      return { min, max };
    };

    const applyRange = (min: number, max: number) => {
      const next = clampRange(min, max);
      const xOptions = chart.options?.scales?.x;
      if (!xOptions) return;
      xOptions.min = next.min;
      xOptions.max = next.max;
      const full = isFullRange(next);
      zoomRangeRef.current = {
        min: toSeconds(next.min),
        max: toSeconds(next.max),
        isCustom: !full,
      };
      chart.update("none");
    };

    const zoomAtClientX = (clientX: number, factor: number) => {
      const xScale = chart.scales.x;
      if (!xScale) return;
      const rect = canvas.getBoundingClientRect();
      const pixelX = clientX - rect.left;
      const centerValue = xScale.getValueForPixel(pixelX);
      if (centerValue == null || !Number.isFinite(centerValue)) return;

      const { min, max } = getCurrentRange();
      const span = Math.max(1, max - min);
      const nextSpan = Math.max(
        Math.min(minVisibleSpanPoints, maxX || 1),
        span * factor,
      );
      const ratio = (centerValue - min) / span;
      const nextMin = centerValue - ratio * nextSpan;
      const nextMax = nextMin + nextSpan;
      applyRange(nextMin, nextMax);
    };

    const panByPixels = (deltaPixels: number) => {
      const xScale = chart.scales.x;
      if (!xScale) return;
      const { min, max } = getCurrentRange();
      const span = Math.max(1, max - min);
      const pxSpan = Math.max(1, xScale.right - xScale.left);
      const deltaX = (deltaPixels / pxSpan) * span;
      applyRange(min + deltaX, max + deltaX);
    };

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = event.deltaY < 0 ? 0.9 : 1.1;
      zoomAtClientX(event.clientX, factor);
    };

    const onMouseDown = (event: MouseEvent) => {
      interactionRef.current.dragging = true;
      interactionRef.current.lastClientX = event.clientX;
    };

    const onMouseMove = (event: MouseEvent) => {
      if (!interactionRef.current.dragging) return;
      event.preventDefault();
      const delta = interactionRef.current.lastClientX - event.clientX;
      interactionRef.current.lastClientX = event.clientX;
      panByPixels(delta);
    };

    const stopMouseDrag = () => {
      interactionRef.current.dragging = false;
    };

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 1) {
        interactionRef.current.dragging = true;
        interactionRef.current.lastClientX = event.touches[0].clientX;
        interactionRef.current.pinchDistance = 0;
      } else if (event.touches.length === 2) {
        const [a, b] = event.touches;
        interactionRef.current.dragging = false;
        interactionRef.current.pinchDistance = Math.hypot(
          a.clientX - b.clientX,
          a.clientY - b.clientY,
        );
      }
    };

    const onTouchMove = (event: TouchEvent) => {
      event.preventDefault();

      if (event.touches.length === 1 && interactionRef.current.dragging) {
        const clientX = event.touches[0].clientX;
        const delta = interactionRef.current.lastClientX - clientX;
        interactionRef.current.lastClientX = clientX;
        panByPixels(delta);
        return;
      }

      if (event.touches.length === 2) {
        const [a, b] = event.touches;
        const distance = Math.hypot(
          a.clientX - b.clientX,
          a.clientY - b.clientY,
        );
        const centerX = (a.clientX + b.clientX) / 2;

        if (interactionRef.current.pinchDistance > 0) {
          const factor = interactionRef.current.pinchDistance / distance;
          zoomAtClientX(centerX, factor);
        }
        interactionRef.current.pinchDistance = distance;
      }
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length === 0) {
        interactionRef.current.dragging = false;
        interactionRef.current.pinchDistance = 0;
      } else if (event.touches.length === 1) {
        interactionRef.current.dragging = true;
        interactionRef.current.lastClientX = event.touches[0].clientX;
        interactionRef.current.pinchDistance = 0;
      }
    };

    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", stopMouseDrag);
    canvas.addEventListener("mouseleave", stopMouseDrag);
    canvas.addEventListener("touchstart", onTouchStart, { passive: false });
    canvas.addEventListener("touchmove", onTouchMove, { passive: false });
    canvas.addEventListener("touchend", onTouchEnd);
    canvas.addEventListener("touchcancel", onTouchEnd);

    return () => {
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", stopMouseDrag);
      canvas.removeEventListener("mouseleave", stopMouseDrag);
      canvas.removeEventListener("touchstart", onTouchStart);
      canvas.removeEventListener("touchmove", onTouchMove);
      canvas.removeEventListener("touchend", onTouchEnd);
      canvas.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [maxX, minVisibleSpanPoints, clampRange, isFullRange, toSeconds]);

  return {
    chartRef,
    renderRange,
    toSeconds,
    toIndex,
    clampRange,
    isFullRange,
  };
}
