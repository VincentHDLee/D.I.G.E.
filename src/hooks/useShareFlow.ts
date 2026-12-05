/**
 * 分享流程（一句话定位：**把"生成分享码 → 弹窗 → 复制/系统分享 → 状态提示"这一套从 App 里摘出来**）。
 *
 * 为什么单独拆：这套东西有 5 个 state、1 个计时器 ref 和 7 个回调，
 * 和求解器完全无关，却是 App 里最容易和别的逻辑搅在一起的部分。
 *
 * 口径保持不变：
 * 1. 结果未过期时分享「这份结果实际用的参数」，过期时分享当前输入；
 * 2. 两种编码都失败才算失败，此时不打开弹窗；
 * 3. 状态提示用「先隐藏 → 下一帧显示 → 定时淡出」的两段动画，避免闪烁不触发。
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import type { CalcParams, SolutionResult } from "../types/calc";
import { buildGridCode } from "../utils/gridCode";
import { reportError } from "../utils/reportError";
import { buildShareUrl, type ShareParams } from "../utils/shareParams";

const SHARE_STATUS_VISIBLE_MS = 1800;
const SHARE_STATUS_FADE_MS = 220;

export interface UseShareFlowOptions {
  params: CalcParams;
  /** 当前结果是否与输入不符（不符时分享当前输入而不是结果里的参数） */
  paramsDirty: boolean;
  solutions: SolutionResult[];
  selectedIndex: number;
}

export interface ShareFlow {
  modalOpen: boolean;
  shareUrl: string;
  gridCode: string;
  statusMessage: string;
  statusVisible: boolean;
  openShareModal: () => void;
  closeShareModal: () => void;
  copyShareUrl: () => Promise<void>;
  copyGridCode: () => Promise<void>;
  nativeShare: () => Promise<void>;
  showStatus: (message: string) => void;
}

export function useShareFlow({
  params,
  paramsDirty,
  solutions,
  selectedIndex,
}: UseShareFlowOptions): ShareFlow {
  const { t } = useI18n();

  const [statusMessage, setStatusMessage] = useState("");
  const [statusVisible, setStatusVisible] = useState(false);
  const statusTimer = useRef<{
    hide: ReturnType<typeof setTimeout> | null;
    clear: ReturnType<typeof setTimeout> | null;
    frame: number | null;
  }>({ hide: null, clear: null, frame: null });

  const [modalOpen, setModalOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [gridCode, setGridCode] = useState("");

  // 卸载时把三个计时器收干净，避免离开页面后还在 setState
  useEffect(() => {
    const timer = statusTimer.current;
    return () => {
      if (timer.hide) clearTimeout(timer.hide);
      if (timer.clear) clearTimeout(timer.clear);
      if (timer.frame && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(timer.frame);
      }
    };
  }, []);

  const showStatus = useCallback((message: string) => {
    if (!message) return;
    const timer = statusTimer.current;
    if (timer.hide) clearTimeout(timer.hide);
    if (timer.clear) clearTimeout(timer.clear);
    if (timer.frame && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(timer.frame);
    }

    setStatusMessage(message);
    setStatusVisible(false);
    if (
      typeof window !== "undefined" &&
      typeof window.requestAnimationFrame === "function"
    ) {
      timer.frame = window.requestAnimationFrame(() => setStatusVisible(true));
    } else {
      setStatusVisible(true);
    }

    timer.hide = setTimeout(
      () => setStatusVisible(false),
      SHARE_STATUS_VISIBLE_MS,
    );
    timer.clear = setTimeout(
      () => setStatusMessage(""),
      SHARE_STATUS_VISIBLE_MS + SHARE_STATUS_FADE_MS,
    );
  }, []);

  const getCopyErrorReason = useCallback(
    (error: Error) => {
      const name = error?.name || "";
      if (name === "NotAllowedError") return t("copyFailedReasonPermission");
      if (name === "SecurityError") return t("copyFailedReasonInsecure");
      if (name === "NotFoundError") return t("copyFailedReasonUnavailable");
      return t("copyFailedReasonUnknown");
    },
    [t],
  );

  const openShareModal = useCallback(() => {
    const shareParams = !paramsDirty
      ? (solutions[selectedIndex]?.effectiveParams ?? params)
      : params;
    const sharePayload = shareParams as ShareParams;
    const nextUrl = buildShareUrl(sharePayload);
    const nextCode = buildGridCode(sharePayload);
    if (!nextUrl && !nextCode) {
      showStatus(t("shareFailed"));
      return;
    }

    if (nextUrl) {
      window.history.replaceState({}, "", nextUrl);
      setShareUrl(nextUrl);
    } else {
      setShareUrl("");
    }
    setGridCode(nextCode || "");
    setModalOpen(true);
  }, [params, paramsDirty, solutions, selectedIndex, showStatus, t]);

  const closeShareModal = useCallback(() => {
    setModalOpen(false);
  }, []);

  const copyTextToClipboard = useCallback(
    async (text: string, successKey: string) => {
      if (!text) {
        showStatus(t("shareFailed"));
        return;
      }
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          showStatus(t(successKey));
        } else {
          window.prompt(t("shareCopyPrompt"), text);
          showStatus(t(successKey));
        }
      } catch (error) {
        reportError("copy-link", error);
        const reason = getCopyErrorReason(error as Error);
        showStatus(`${t("copyFailed")}: ${reason}`);
      }
    },
    [showStatus, t, getCopyErrorReason],
  );

  const copyShareUrl = useCallback(async () => {
    await copyTextToClipboard(shareUrl, "shareCopied");
  }, [shareUrl, copyTextToClipboard]);

  const copyGridCode = useCallback(async () => {
    await copyTextToClipboard(gridCode, "gridCodeCopied");
  }, [gridCode, copyTextToClipboard]);

  const nativeShare = useCallback(async () => {
    if (!shareUrl || !navigator.share) return;
    try {
      await navigator.share({ title: document.title, url: shareUrl });
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return;
      reportError("share", error);
      showStatus(t("shareFailed"));
    }
  }, [shareUrl, showStatus, t]);

  return {
    modalOpen,
    shareUrl,
    gridCode,
    statusMessage,
    statusVisible,
    openShareModal,
    closeShareModal,
    copyShareUrl,
    copyGridCode,
    nativeShare,
    showStatus,
  };
}
