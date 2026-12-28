import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n";
import Icon from "../ui/Icon";

/**
 * 顶栏一级「发电方式」切换。
 *
 * - 桌面端：两个标签平铺，鼠标悬浮时说明吸附在**该标签正下方**
 * - 移动端：收成一个按钮，点开抽屉；说明直接写在每个条目下方，
 *   不使用浮层，避免与抽屉本身重叠遮挡
 */

import type { FeedMode } from "../../types/feedMode";
export type { FeedMode };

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
  {
    value: "binary",
    labelKey: "feedModeBinary",
    descKey: "feedModeBinaryDesc",
  },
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
  /** 桌面端悬浮到的模式；仅在支持 hover 的设备上生效 */
  const [hoverMode, setHoverMode] = useState<FeedMode | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // 安卓浏览器会把触摸模拟成 mouseenter，用媒体查询门控掉
  const [hoverCapable] = useState(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches,
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  const current = MODES.find((item) => item.value === mode) ?? MODES[0];

  return (
    <div ref={containerRef} className="relative">
      {/* 桌面端：平铺标签，说明吸附在对应标签正下方 */}
      <div
        className="hidden lg:flex items-center gap-1"
        role="tablist"
        aria-label={t("feedModeLabel")}
      >
        {MODES.map((item) => {
          const active = item.value === mode;
          return (
            <div key={item.value} className="relative">
              <button
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChange(item.value)}
                onMouseEnter={
                  hoverCapable ? () => setHoverMode(item.value) : undefined
                }
                onMouseLeave={
                  hoverCapable
                    ? () =>
                        setHoverMode((prev) =>
                          prev === item.value ? null : prev,
                        )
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
              {hoverMode === item.value ? (
                <div
                  role="tooltip"
                  className="pointer-events-none absolute left-0 top-full mt-1 z-50 w-[240px] px-2.5 py-1.5 text-[11px] leading-4 bg-endfield-gray border border-endfield-yellow/60 text-endfield-text-light shadow-xl"
                >
                  {t(item.descKey)}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* 移动端：抽屉，说明内联在条目里 */}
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
          <div
            role="tablist"
            aria-label={t("feedModeLabel")}
            className="absolute left-0 top-full mt-1 z-50 w-[240px] bg-endfield-gray border border-endfield-gray-light shadow-xl"
          >
            {MODES.map((item) => (
              <div key={item.value}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={item.value === mode}
                  onClick={() => {
                    onChange(item.value);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 transition-colors ${
                    item.value === mode
                      ? "text-endfield-yellow bg-endfield-yellow/10"
                      : "text-endfield-text-light hover:text-endfield-yellow"
                  }`}
                >
                  <span className="block text-sm">{t(item.labelKey)}</span>
                  <span className="mt-0.5 block text-[11px] leading-4 text-endfield-text/60">
                    {t(item.descKey)}
                  </span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
