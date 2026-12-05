/**
 * 蓝图的缩放与手势（一句话定位：**滚轮缩放 + 双指捏合，从渲染组件里摘出来**）。
 *
 * 为什么单独拆：这四段逻辑只关心"缩放值怎么变"，与蓝图怎么画无关；
 * 混在 980 行的组件里既难读，也没法单独验证边界（缩放下限、双指失效等）。
 *
 * 只在 `mode === "blueprint"` 时响应：其它视图滚动页面不应被吞掉。
 */

import { useCallback, useRef, useState } from "react";

/** 缩放下限 / 上限（倍） */
export const BLUEPRINT_ZOOM_MIN = 1;
export const BLUEPRINT_ZOOM_MAX = 3;

export interface UseBlueprintZoomOptions {
  /** 当前视图模式；只有 blueprint 才响应缩放 */
  mode: string;
}

export interface BlueprintZoom {
  zoom: number;
  setZoom: (next: number | ((prev: number) => number)) => void;
  handleWheel: (event: React.WheelEvent) => void;
  handleTouchStart: (event: React.TouchEvent) => void;
  handleTouchMove: (event: React.TouchEvent) => void;
  handleTouchEnd: () => void;
}

export function clampBlueprintZoom(value: number): number {
  return Math.max(BLUEPRINT_ZOOM_MIN, Math.min(BLUEPRINT_ZOOM_MAX, value));
}

export function useBlueprintZoom({
  mode,
}: UseBlueprintZoomOptions): BlueprintZoom {
  const [zoom, setZoom] = useState(1);
  const pinchRef = useRef({ initialDistance: 0, initialZoom: 1 });

  const handleWheel = useCallback(
    (event: React.WheelEvent) => {
      if (mode !== "blueprint") return;
      event.preventDefault();
      const delta = -event.deltaY * 0.002;
      setZoom((current) => clampBlueprintZoom(current + delta));
    },
    [mode],
  );

  const handleTouchStart = useCallback(
    (event: React.TouchEvent) => {
      if (mode !== "blueprint" || event.touches.length !== 2) return;
      const distance = Math.hypot(
        event.touches[1].clientX - event.touches[0].clientX,
        event.touches[1].clientY - event.touches[0].clientY,
      );
      pinchRef.current = { initialDistance: distance, initialZoom: zoom };
    },
    [mode, zoom],
  );

  const handleTouchMove = useCallback((event: React.TouchEvent) => {
    if (event.touches.length !== 2 || !pinchRef.current.initialDistance) return;
    event.preventDefault();
    const distance = Math.hypot(
      event.touches[1].clientX - event.touches[0].clientX,
      event.touches[1].clientY - event.touches[0].clientY,
    );
    const { initialDistance, initialZoom } = pinchRef.current;
    setZoom(clampBlueprintZoom(initialZoom * (distance / initialDistance)));
  }, []);

  const handleTouchEnd = useCallback(() => {
    pinchRef.current = { initialDistance: 0, initialZoom: 1 };
  }, []);

  return {
    zoom,
    setZoom,
    handleWheel,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
  };
}
