import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n";
import Icon from "../ui/Icon";

/**
 * 顶栏一级「发电方式」切换。
 *
 * 桌面端平铺三个标签；移动端收成一个按钮，点开列表、选中后自动折起——
 * 与早期「周期图表 / 时间显示」的切换手感一致，因为用户并不经常切来切去。
 */

export type FeedMode = "oscillate" | "custom" | "ratio";

const MODES: Array<{ value: FeedMode; labelKey: string; descKey: string }> = [
  {
    value: "oscillate",
    labelKey: "feedModeOscillate",
    descKey: "feedModeOscillateDesc",
  },
  {
    value: "custom",
    labelKey: "feedModeCustom",
    descKey: "feedModeCustomDesc",
  },
  { value: "ratio", labelKey: "feedModeRatio", descKey: "feedModeRatioDesc" },
];

export interface FeedModeSwitchProps {
  mode: FeedMode;
  onChange: (mode: FeedMode) => void;
}

export default function FeedModeSwitch({
  mode,
  onChange,
}: FeedModeSwitchProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  /** 移动端长按后显示说明的模式；null 表示不显示 */
  const [hintMode, setHintMode] = useState<FeedMode | null>(null);
  const longPressRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  // 只在真正支持 hover 的设备上启用悬浮提示：
  // 安卓浏览器会把触摸模拟成 mouseenter，导致提示被"点开"且不消失。
  const [hoverCapable] = useState(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches,
  );

  const current = MODES.find((item) => item.value === mode) ?? MODES[0];

  useEffect(() => {
    if (!hintMode) return;
    const dismiss = () => setHintMode(null);
    // capture 阶段监听，保证先于按钮自身的点击处理；点击别处也能收起
    window.addEventListener("pointerdown", dismiss, true);
    window.addEventListener("scroll", dismiss, true);
    return () => {
      window.removeEventListener("pointerdown", dismiss, true);
      window.removeEventListener("scroll", dismiss, true);
    };
  }, [hintMode]);

  const startLongPress = (value: FeedMode) => {
    if (longPressRef.current) clearTimeout(longPressRef.current);
    longPressRef.current = setTimeout(() => setHintMode(value), 450);
  };
  const endLongPress = () => {
    if (longPressRef.current) {
      clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
  };

  return (
    <div ref={containerRef} className="relative">
      {/* 桌面端：平铺标签 */}
      <div
        className="hidden lg:flex items-center gap-1"
        role="tablist"
        aria-label={t("feedModeLabel")}
      >
        {MODES.map((item) => {
          const active = item.value === mode;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.value)}
              title={t(item.descKey)}
              onMouseEnter={
                hoverCapable ? () => setHintMode(item.value) : undefined
              }
              onMouseLeave={
                hoverCapable
                  ? () =>
                      setHintMode((prev) => (prev === item.value ? null : prev))
                  : undefined
              }
              className={`h-10 px-3 text-sm border transition-colors whitespace-nowrap flex items-center ${
                active
                  ? "border-endfield-yellow text-endfield-yellow bg-endfield-yellow/15"
                  : "bg-endfield-gray border-endfield-gray-light text-endfield-text-light hover:text-endfield-yellow hover:border-endfield-yellow"
              }`}
            >
              {t(item.labelKey)}
            </button>
          );
        })}
      </div>

      {/* 移动端：抽屉式 */}
      <div className="lg:hidden">
        <button
          type="button"
          aria-expanded={open}
          aria-label={t("feedModeLabel")}
          onClick={() => setOpen((value) => !value)}
          className="h-10 px-3 flex items-center gap-2 text-sm border border-endfield-yellow/60 text-endfield-yellow bg-endfield-yellow/10"
        >
          <Icon name="swap_horiz" />
          <span className="max-w-[72px] truncate">{t(current.labelKey)}</span>
        </button>
        {open && (
          <ul
            aria-label={t("feedModeLabel")}
            className="absolute left-0 top-full mt-1 z-50 min-w-[140px] bg-endfield-gray border border-endfield-gray-light shadow-xl list-none p-0"
          >
            {MODES.map((item) => (
              <li key={item.value}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={item.value === mode}
                  onPointerDown={() => startLongPress(item.value)}
                  onPointerUp={endLongPress}
                  onPointerLeave={endLongPress}
                  onPointerCancel={endLongPress}
                  onClick={() => {
                    onChange(item.value);
                    setOpen(false);
                    setHintMode(null);
                  }}
                  className={`w-full text-left px-3 py-2 text-xs transition-colors ${
                    item.value === mode
                      ? "text-endfield-yellow bg-endfield-yellow/10"
                      : "text-endfield-text-light hover:text-endfield-yellow"
                  }`}
                >
                  {t(item.labelKey)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* feed-mode-hint：悬浮 / 长按说明 */}
      {hintMode ? (
        <div
          role="tooltip"
          className="pointer-events-none absolute left-0 top-full mt-1 z-50 max-w-[260px] px-2.5 py-1.5 text-[11px] leading-4 bg-endfield-gray border border-endfield-yellow/60 text-endfield-text-light shadow-xl"
        >
          {t(
            (MODES.find((item) => item.value === hintMode) ?? MODES[0]).descKey,
          )}
        </div>
      ) : null}
    </div>
  );
}
