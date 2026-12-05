/**
 * QQ 群入口（一句话定位：顶栏那颗群按钮 + 悬停弹出的二维码，点二维码复制群号）。
 *
 * 为什么单独拆：它是顶栏里唯一一个带悬浮气泡、二维码渲染和剪贴板写入的入口，
 * 与顶栏其余按钮结构不同；只在中文界面露出，这个判断也一并收在这里。
 */

import { QRCodeSVG } from "qrcode.react";
import { SITE_CONFIG } from "../../config/site";
import { useI18n } from "../../i18n";
import Icon from "../ui/Icon";
import { useQqPopover } from "./useQqPopover";

const QQ_GROUP_URL = SITE_CONFIG.qqGroupUrl;
const QQ_GROUP_NUMBER = "1084531249";

export interface QqGroupEntryProps {
  /** 复制成功后的状态提示（顶栏统一的 toast） */
  onShowStatus?: (msg: string) => void;
}

export default function QqGroupEntry({ onShowStatus }: QqGroupEntryProps) {
  const { t, locale } = useI18n();
  const { show, exiting, onEnter, onLeave } = useQqPopover();

  // 只有中文界面挂 QQ 群入口
  if (locale !== "zh") return null;

  return (
    <fieldset
      aria-label={t("joinQQGroup")}
      className="relative hidden md:block border-0 p-0 m-0"
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      <a
        href={QQ_GROUP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-10 w-10 bg-endfield-gray border border-endfield-gray-light hover:border-endfield-yellow transition-colors items-center justify-center text-endfield-text-light hover:text-endfield-yellow"
        title={t("joinQQGroup")}
        aria-label={t("joinQQGroup")}
      >
        <Icon name="group" />
      </a>
      {show && (
        <button
          type="button"
          onClick={async (e) => {
            e.preventDefault();
            try {
              if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(QQ_GROUP_NUMBER);
                onShowStatus?.(t("qqGroupCopied"));
              }
            } catch {
              // ignore
            }
          }}
          className={`absolute right-0 top-full mt-2 px-3 pt-3 pb-2 bg-endfield-gray border border-endfield-yellow/50 shadow-xl z-50 animate-qr-enter origin-top-right transition-opacity duration-200 flex flex-col items-center cursor-pointer ${
            exiting ? "opacity-0" : "opacity-100"
          }`}
          title={t("qqGroupCopyLabel")}
          aria-label={t("qqGroupCopyLabel")}
        >
          <QRCodeSVG
            value={QQ_GROUP_URL}
            size={160}
            level="M"
            bgColor="#ffffff"
            fgColor="#0a0a0a"
            marginSize={2}
          />
          <p className="mt-2 text-center text-xs text-endfield-text-light leading-none">
            {t("scanToJoinGroup")}
          </p>
          <span className="mt-1.5 text-xs text-endfield-yellow hover:text-endfield-yellow-glow underline underline-offset-2 transition-colors">
            1084531249
          </span>
        </button>
      )}
    </fieldset>
  );
}
