/**
 * QQ 群二维码气泡的悬停状态（一句话定位：悬停 200ms 才弹出、移开 200ms 淡出后卸载，
 * 以及卸载时清掉定时器）。
 *
 * 为什么单独拆：这是纯计时器状态机，和二维码怎么画无关；留个入口按钮上会夹在顶栏
 * 布局里，看不出它其实有「延迟开 / 延迟关」两条路径。
 */

import { useEffect, useRef, useState } from "react";

/** 悬停多久才弹出，避免鼠标划过就闪 */
const HOVER_OPEN_DELAY_MS = 200;
/** 淡出动画时长，结束后才真正卸载气泡 */
const EXIT_DURATION_MS = 200;

export interface QqPopover {
  /** 气泡是否挂载 */
  show: boolean;
  /** 正在淡出（此时仍挂载，但透明度为 0） */
  exiting: boolean;
  onEnter: () => void;
  onLeave: () => void;
}

export function useQqPopover(): QqPopover {
  const [show, setShow] = useState(false);
  const [exiting, setExiting] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 卸载时清定时器，避免组件走了还 setState
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const onEnter = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setExiting(false);
    timerRef.current = setTimeout(() => setShow(true), HOVER_OPEN_DELAY_MS);
  };

  const onLeave = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!show) return;
    setExiting(true);
    timerRef.current = setTimeout(() => {
      setShow(false);
      setExiting(false);
    }, EXIT_DURATION_MS);
  };

  return { show, exiting, onEnter, onLeave };
}
