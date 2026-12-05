/**
 * 顶栏两个弹出菜单的状态与交互（一句话定位：语言下拉与「更多」菜单的开关、键盘、
 * 点击外部、Esc、打开时的初始焦点，全部收进一个 hook）。
 *
 * 为什么单独拆：这两套菜单共用同一组 roving focus 规则，却各自有独立的开关状态与
 * DOM 引用；原来占了组件 220 行，且与顶栏布局无关。菜单项的文案与渲染留在组件里。
 *
 * 初始焦点的三种意图（`langMenuOpenFocusRef`）：`selected` = 当前语言，
 * `first` / `last` = 键盘上下方向初次打开。
 */

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  focusTrigger,
  getMenuItems,
  LISTBOX_OPTION_SELECTOR,
  MENU_ITEM_SELECTOR,
  moveFocus,
} from "./headerA11y";

/** 语言菜单初始焦点：当前选中项，或首/末项 */
type LangMenuFocus = "selected" | "first" | "last";
/** 「更多」菜单初始焦点：首/末项 */
type MoreMenuFocus = "first" | "last";

export interface HeaderMenus {
  langMenuId: string;
  moreMenuId: string;
  langMenuButtonId: string;
  moreMenuButtonId: string;
  langMenuRef: React.RefObject<HTMLElement | null>;
  moreMenuRef: React.RefObject<HTMLElement | null>;
  langMenuButtonRef: React.RefObject<HTMLButtonElement | null>;
  moreMenuButtonRef: React.RefObject<HTMLButtonElement | null>;
  langMenuListRef: React.RefObject<HTMLDivElement | null>;
  moreMenuListRef: React.RefObject<HTMLDivElement | null>;
  showLangMenu: boolean;
  showMoreMenu: boolean;
  /** 点语言按钮：按「当前选中项」打开或关闭 */
  toggleLangMenu: () => void;
  /** 键盘方向键打开语言菜单 */
  openLangMenu: (focus: Exclude<LangMenuFocus, "selected">) => void;
  /** 点「更多」按钮：从首项开始打开或关闭 */
  toggleMoreMenu: () => void;
  /** 键盘方向键打开「更多」菜单 */
  openMoreMenu: (focus: MoreMenuFocus) => void;
  closeLangMenu: (restoreFocus?: boolean) => void;
  closeMoreMenu: (restoreFocus?: boolean) => void;
  handleLangMenuKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void;
  handleLangMenuButtonKeyDown: (
    event: React.KeyboardEvent<HTMLButtonElement>,
  ) => void;
  handleMoreMenuKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void;
  handleMoreMenuButtonKeyDown: (
    event: React.KeyboardEvent<HTMLButtonElement>,
  ) => void;
}

export function useHeaderMenus(): HeaderMenus {
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const langMenuRef = useRef<HTMLElement | null>(null);
  const moreMenuRef = useRef<HTMLElement | null>(null);
  const langMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const moreMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const langMenuListRef = useRef<HTMLDivElement | null>(null);
  const moreMenuListRef = useRef<HTMLDivElement | null>(null);
  const langMenuOpenFocusRef = useRef<LangMenuFocus>("selected");
  const moreMenuOpenFocusRef = useRef<MoreMenuFocus>("first");

  const langMenuId = useId();
  const moreMenuId = useId();
  const langMenuButtonId = `${langMenuId}-button`;
  const moreMenuButtonId = `${moreMenuId}-button`;

  const closeLangMenu = useCallback((restoreFocus = false) => {
    setShowLangMenu(false);
    if (restoreFocus) {
      focusTrigger(langMenuButtonRef);
    }
  }, []);

  const closeMoreMenu = useCallback((restoreFocus = false) => {
    setShowMoreMenu(false);
    if (restoreFocus) {
      focusTrigger(moreMenuButtonRef);
    }
  }, []);

  const toggleLangMenu = useCallback(() => {
    langMenuOpenFocusRef.current = "selected";
    setShowLangMenu((prev) => !prev);
  }, []);

  const openLangMenu = useCallback(
    (focus: Exclude<LangMenuFocus, "selected">) => {
      langMenuOpenFocusRef.current = focus;
      setShowLangMenu(true);
    },
    [],
  );

  const toggleMoreMenu = useCallback(() => {
    moreMenuOpenFocusRef.current = "first";
    setShowMoreMenu((prev) => !prev);
  }, []);

  const openMoreMenu = useCallback((focus: MoreMenuFocus) => {
    moreMenuOpenFocusRef.current = focus;
    setShowMoreMenu(true);
  }, []);

  // 点外部关闭：两个菜单各自判断，互不影响
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        langMenuRef.current &&
        !langMenuRef.current.contains(e.target as Node)
      ) {
        closeLangMenu(false);
      }
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node)
      ) {
        closeMoreMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [closeLangMenu, closeMoreMenu]);

  // Esc 逐层关闭：语言菜单优先，其次「更多」
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;

      if (showLangMenu) {
        event.preventDefault();
        closeLangMenu(true);
        return;
      }

      if (showMoreMenu) {
        event.preventDefault();
        closeMoreMenu(true);
      }
    };

    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [showLangMenu, showMoreMenu, closeLangMenu, closeMoreMenu]);

  // 打开后把焦点放进菜单，否则键盘用户还要再 Tab 一次
  useEffect(() => {
    if (!showMoreMenu) return;

    const items = getMenuItems(moreMenuListRef.current, MENU_ITEM_SELECTOR);
    if (items.length === 0) return;
    const target =
      moreMenuOpenFocusRef.current === "last"
        ? items[items.length - 1]
        : items[0];
    target.focus();
  }, [showMoreMenu]);

  useEffect(() => {
    if (!showLangMenu) return;

    const options = getMenuItems(
      langMenuListRef.current,
      LISTBOX_OPTION_SELECTOR,
    );
    if (options.length === 0) return;

    let target: HTMLElement = options[0];
    if (langMenuOpenFocusRef.current === "last") {
      target = options[options.length - 1];
    } else if (langMenuOpenFocusRef.current === "selected") {
      target =
        options.find(
          (option) => option.getAttribute("aria-selected") === "true",
        ) || options[0];
    }
    target.focus();
  }, [showLangMenu]);

  const handleMoreMenuKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const items = getMenuItems(moreMenuListRef.current, MENU_ITEM_SELECTOR);
      const active = document.activeElement as HTMLElement | null;

      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          moveFocus(items, "next", active);
          break;
        case "ArrowUp":
          event.preventDefault();
          moveFocus(items, "prev", active);
          break;
        case "Home":
          event.preventDefault();
          moveFocus(items, "first", active);
          break;
        case "End":
          event.preventDefault();
          moveFocus(items, "last", active);
          break;
        case "Escape":
          event.preventDefault();
          closeMoreMenu(true);
          break;
        case "Tab":
          closeMoreMenu(false);
          break;
      }
    },
    [closeMoreMenu],
  );

  const handleMoreMenuButtonKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        openMoreMenu("first");
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        openMoreMenu("last");
        return;
      }

      if (event.key === "Escape" && showMoreMenu) {
        event.preventDefault();
        closeMoreMenu(true);
      }
    },
    [showMoreMenu, closeMoreMenu, openMoreMenu],
  );

  const handleLangMenuKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const options = getMenuItems(
        langMenuListRef.current,
        LISTBOX_OPTION_SELECTOR,
      );
      const active = document.activeElement as HTMLElement | null;

      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          moveFocus(options, "next", active);
          break;
        case "ArrowUp":
          event.preventDefault();
          moveFocus(options, "prev", active);
          break;
        case "Home":
          event.preventDefault();
          moveFocus(options, "first", active);
          break;
        case "End":
          event.preventDefault();
          moveFocus(options, "last", active);
          break;
        case " ":
        case "Enter":
          if (active && options.includes(active)) {
            event.preventDefault();
            active.click();
          }
          break;
        case "Escape":
          event.preventDefault();
          closeLangMenu(true);
          break;
        case "Tab":
          closeLangMenu(false);
          break;
      }
    },
    [closeLangMenu],
  );

  const handleLangMenuButtonKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        openLangMenu("first");
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        openLangMenu("last");
        return;
      }

      if (event.key === "Escape" && showLangMenu) {
        event.preventDefault();
        closeLangMenu(true);
      }
    },
    [showLangMenu, closeLangMenu, openLangMenu],
  );

  return {
    langMenuId,
    moreMenuId,
    langMenuButtonId,
    moreMenuButtonId,
    langMenuRef,
    moreMenuRef,
    langMenuButtonRef,
    moreMenuButtonRef,
    langMenuListRef,
    moreMenuListRef,
    showLangMenu,
    showMoreMenu,
    toggleLangMenu,
    openLangMenu,
    toggleMoreMenu,
    openMoreMenu,
    closeLangMenu,
    closeMoreMenu,
    handleLangMenuKeyDown,
    handleLangMenuButtonKeyDown,
    handleMoreMenuKeyDown,
    handleMoreMenuButtonKeyDown,
  };
}
