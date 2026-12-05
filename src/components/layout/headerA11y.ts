/**
 * 顶栏菜单的键盘可达性助手（一句话定位：焦点怎么在菜单项之间走、点击外部怎么关，
 * 这几段与 React 无关的 DOM 逻辑集中在这里）。
 *
 * 为什么单独拆：语言菜单和「更多」菜单共用同一套 roving focus 规则，
 * 原来两套各写一遍，改一处很容易漏另一处。
 */

import type { RefObject } from "react";

/** 「更多」菜单的项：menuitem 与 menuitemradio 都算 */
export const MENU_ITEM_SELECTOR = '[role="menuitem"],[role="menuitemradio"]';
/** 语言菜单的项 */
export const LISTBOX_OPTION_SELECTOR = '[role="option"]';

/** 把焦点还给触发按钮；默认下一帧再focus，避免同一次事件里被浏览器抢回 */
export function focusTrigger(
  triggerRef: RefObject<HTMLButtonElement | null>,
  useRaf: boolean = true,
) {
  if (!triggerRef.current) return;
  if (
    useRaf &&
    typeof window !== "undefined" &&
    typeof window.requestAnimationFrame === "function"
  ) {
    window.requestAnimationFrame(() => triggerRef.current?.focus());
    return;
  }
  triggerRef.current.focus();
}

/** 取容器里当前**可见且未禁用**的菜单项（隐藏项不参与键盘循环） */
export function getMenuItems(
  container: HTMLElement | null,
  selector: string,
): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (item) =>
      !item.hasAttribute("disabled") &&
      (item.offsetWidth > 0 ||
        item.offsetHeight > 0 ||
        item.getClientRects().length > 0),
  );
}

/** 按方向移动焦点；首尾循环 */
export function moveFocus(
  items: HTMLElement[],
  direction: "next" | "prev" | "first" | "last",
  activeElement: HTMLElement | null,
) {
  if (items.length === 0) return;

  let nextIndex = activeElement ? items.indexOf(activeElement) : -1;
  if (direction === "first") {
    nextIndex = 0;
  } else if (direction === "last") {
    nextIndex = items.length - 1;
  } else if (direction === "next") {
    nextIndex = nextIndex < 0 ? 0 : (nextIndex + 1) % items.length;
  } else {
    nextIndex =
      nextIndex < 0
        ? items.length - 1
        : (nextIndex - 1 + items.length) % items.length;
  }

  items[nextIndex]?.focus();
}
