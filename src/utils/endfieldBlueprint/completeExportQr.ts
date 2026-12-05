/**
 * 分享链接二维码 → 可直接 drawImage 的图片（一句话定位：把二维码临时渲染到离屏节点、
 * 抓成 canvas、再转成 HTMLImageElement）。
 *
 * 为什么单独拆：它是完整导出图里唯一需要挂 React 根、等两帧渲染的异步步骤，
 * 与几何布局无关；失败只警告不抛错，导出图退化为没有二维码。
 */

import { QRCodeCanvas } from "qrcode.react";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { reportWarning } from "../reportError";
import { blobToImage, canvasToBlob } from "./drawUtils";

/** 二维码像素尺寸下限与默认值 */
const MIN_QR_SIZE = 96;
const DEFAULT_QR_SIZE = 240;

/**
 * 渲染分享二维码；没有链接或拿不到 DOM 时返回 null。
 * 出错只上报警告，不阻断整张导出图。
 */
export async function buildShareQrCodeImage(
  shareUrl: string,
  options: Record<string, unknown> = {},
): Promise<HTMLImageElement | null> {
  const value = typeof shareUrl === "string" ? shareUrl.trim() : "";
  if (!value) return null;
  if (typeof document === "undefined") return null;

  const mountNode = document.createElement("div");
  const size = Number.isFinite(options.size)
    ? Math.max(MIN_QR_SIZE, Math.round(options.size as number))
    : DEFAULT_QR_SIZE;
  mountNode.style.position = "fixed";
  mountNode.style.left = "-10000px";
  mountNode.style.top = "-10000px";
  mountNode.style.width = `${size}px`;
  mountNode.style.height = `${size}px`;
  mountNode.style.opacity = "0";
  mountNode.style.pointerEvents = "none";

  const host = document.body || document.documentElement;
  if (!host) return null;
  host.appendChild(mountNode);

  const root = createRoot(mountNode);
  const waitForPaint = () =>
    new Promise<void>((resolve) => {
      if (
        typeof window !== "undefined" &&
        typeof window.requestAnimationFrame === "function"
      ) {
        window.requestAnimationFrame(() => resolve());
        return;
      }
      setTimeout(resolve, 0);
    });

  try {
    root.render(
      createElement(QRCodeCanvas, {
        value,
        size,
        level: "L",
        bgColor: "#f2d378",
        fgColor: "#0d1218",
        marginSize: 1,
      }),
    );
    await waitForPaint();
    await waitForPaint();

    const qrCanvas = mountNode.querySelector("canvas");
    if (!qrCanvas || qrCanvas.tagName !== "CANVAS") {
      return null;
    }

    const blob = await canvasToBlob(qrCanvas, "image/png");
    return blobToImage(blob);
  } catch (error) {
    reportWarning("share-qr", "二维码渲染失败", error);
    return null;
  } finally {
    root.unmount();
    mountNode.remove();
  }
}
