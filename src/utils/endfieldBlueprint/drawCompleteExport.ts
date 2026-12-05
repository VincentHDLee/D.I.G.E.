import { SITE_CONFIG } from "../../config/site";
/**
 * 完整导出图绘制与编排
 *
 * 拆成三段（2026-12-05）：
 *  ① 文案与信息区 → `completeExportLabels.ts`
 *  ② 尺寸测量 → `completeExportLayout.ts`（量完再画，布局口径集中一处）
 *  ③ 分享二维码 → `completeExportQr.ts`
 *
 * 本文件只剩：取数据 → 量 → 按顺序落笔。
 * **绘制顺序敏感**：面板、标题、曲线的先后决定遮挡关系，改动前先跑一次真机导出。
 */

import type { CalcParams, SolutionResult } from "../../types/calc";
import { buildPoolSegments } from "../poolChartSegments";
import type { BranchBlueprint } from "./blueprintCore";
import {
  buildExportParamsPayload,
  getBranchDenominatorToken,
  getBranchPowerToken,
  getExportTargetPower,
} from "./blueprintCore";
import {
  buildCompleteInfoSections,
  getCompleteExportLabels,
} from "./completeExportLabels";
import {
  type MeasuredBranchImage,
  measureCompleteExportLayout,
} from "./completeExportLayout";
import { buildShareQrCodeImage } from "./completeExportQr";
import { buildBranchPngBlob } from "./drawBranchPng";
import { buildPreciseChartPngBlob } from "./drawPreciseChart";
import {
  blobToImage,
  COMPLETE_EXPORT_IMAGE_STYLE,
  canvasToBlob,
  drawPanel,
  ensureCanvasFontReady,
  formatExportValue,
  getCanvasFontFamily,
  wrapTextLines,
} from "./drawUtils";

const DEFAULT_COMPLETE_EXPORT_WEBSITE = SITE_CONFIG.canonicalOrigin;

export interface CompleteExportImageOptions {
  params?: CalcParams;
  solution?: SolutionResult;
  targetPower?: number;
  completeLabels?: Record<string, unknown>;
  shareUrl?: string;
  websiteUrl?: string;
  chartLabels?: Record<string, string>;
  batteryCapacity?: number;
  fontFamily?: string;
  canvasWidth?: number;
  chartWidth?: number;
  chartHeight?: number;
  [key: string]: unknown;
}

export async function buildCompleteExportImageBlob(
  branches: BranchBlueprint[],
  options: CompleteExportImageOptions = {},
): Promise<Blob> {
  const items = Array.isArray(branches) ? branches.filter(Boolean) : [];
  if (items.length === 0) {
    throw new Error("No branch blueprint data provided.");
  }

  const labels = getCompleteExportLabels(options.completeLabels ?? {});
  const targetPower = getExportTargetPower(options.solution ?? undefined, {
    targetPower: options.targetPower,
  });
  const includePreciseChart = Boolean(options.solution);
  const payload = buildExportParamsPayload({
    params: options.params,
    solution: options.solution,
    branches: items,
    includePng: true,
    includePreciseChart,
    targetPower,
  });
  const infoSections = buildCompleteInfoSections(payload, labels);
  const solutionSummary = (payload.solutionSummary || {}) as Record<
    string,
    unknown
  >;

  const fontFamily = getCanvasFontFamily(options);
  await ensureCanvasFontReady(fontFamily);

  const canvasWidth =
    typeof options.canvasWidth === "number" &&
    Number.isFinite(options.canvasWidth)
      ? Math.max(1200, Math.round(options.canvasWidth))
      : COMPLETE_EXPORT_IMAGE_STYLE.width;
  const { padding, sectionGap, cardPadding, branchGap } =
    COMPLETE_EXPORT_IMAGE_STYLE;
  const chartTargetWidth =
    typeof options.chartWidth === "number" &&
    Number.isFinite(options.chartWidth)
      ? Math.max(800, Math.round(options.chartWidth))
      : Math.max(800, Math.round(canvasWidth - padding * 2 - cardPadding * 2));
  const chartTargetHeight =
    typeof options.chartHeight === "number" &&
    Number.isFinite(options.chartHeight)
      ? Math.max(450, Math.round(options.chartHeight))
      : Math.max(450, Math.round(chartTargetWidth * 0.38));

  const chartBlob =
    includePreciseChart && options.solution
      ? await buildPreciseChartPngBlob(options.solution, {
          targetPower,
          batteryCapacity: options.batteryCapacity,
          minBatteryThreshold: options.params?.minBatteryPercent,
          chartLabels: options.chartLabels,
          fontFamily,
          chartWidth: chartTargetWidth,
          chartHeight: chartTargetHeight,
          poolSegments: buildPoolSegments(options.params),
        })
      : null;
  const chartImage = chartBlob ? await blobToImage(chartBlob) : null;
  const shareQrImage = await buildShareQrCodeImage(options.shareUrl ?? "");

  const branchImages: MeasuredBranchImage[] = [];
  for (let index = 0; index < items.length; index += 1) {
    const branch = items[index];
    const branchBlob = await buildBranchPngBlob(branch, {
      ...options,
      fontFamily,
      branchLabel: `${labels.branch} ${index + 1}`,
    });
    const branchImage = await blobToImage(branchBlob);
    branchImages.push({ image: branchImage, branch, index });
  }

  const footnoteText =
    typeof labels.footnote === "string" ? labels.footnote.trim() : "";
  const websiteText =
    typeof options.websiteUrl === "string" && options.websiteUrl.trim()
      ? options.websiteUrl.trim()
      : DEFAULT_COMPLETE_EXPORT_WEBSITE;

  const layout = measureCompleteExportLayout({
    canvasWidth,
    fontFamily,
    infoSections,
    chartImage,
    branchImages,
    hasShareQr: Boolean(shareQrImage),
    footnoteText,
    websiteText,
    labels,
  });
  const {
    contentWidth,
    titleBlockHeight,
    panelTitleHeight,
    infoPanelHeight,
    infoColumnGap,
    infoTextMaxWidth,
    infoLineHeight,
    parameterLines,
    summaryLines,
    chartDrawWidth,
    chartDrawHeight,
    chartPanelHeight,
    branchRows,
    branchRowCellWidths,
    branchRowHeights,
    branchesPanelHeight,
    labelAreaHeight,
    imageTopPadding,
    imageBottomPadding,
    branchCardGapY,
    footerSections,
    footnoteGap,
    footnoteFontSize,
    footnoteLineHeight,
    footnoteSectionGap,
    canvasHeight,
  } = layout;

  const canvas = document.createElement("canvas");
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D context is unavailable.");
  }

  context.fillStyle = COMPLETE_EXPORT_IMAGE_STYLE.background;
  context.fillRect(0, 0, canvasWidth, canvasHeight);

  let cursorY = padding;
  const qrSize = shareQrImage
    ? Math.min(148, Math.max(120, titleBlockHeight - 8))
    : 0;
  const titleTextMaxWidth = shareQrImage
    ? Math.max(280, contentWidth - qrSize - 16)
    : contentWidth;
  const titleY = shareQrImage ? cursorY + 8 : cursorY;
  const summaryY = shareQrImage ? cursorY + 62 : cursorY + 46;
  const exportTimeY = shareQrImage ? cursorY + 90 : cursorY + 70;

  context.fillStyle = COMPLETE_EXPORT_IMAGE_STYLE.titleColor;
  context.font = `700 36px ${fontFamily}`;
  context.textAlign = "left";
  context.textBaseline = "top";
  context.fillText(
    String(labels.title ?? ""),
    padding,
    titleY,
    titleTextMaxWidth,
  );

  context.fillStyle = COMPLETE_EXPORT_IMAGE_STYLE.subtitleColor;
  context.font = `500 18px ${fontFamily}`;
  const exportTime = `${labels.exportTime}: ${payload.exportedAt}`;
  const summaryText = `${labels.branchCount}: ${formatExportValue(solutionSummary.branchCount, String(items.length))} | ${labels.actualPower}: ${formatExportValue(solutionSummary.avgPower)}w`;
  const summaryLine =
    wrapTextLines(context, summaryText, titleTextMaxWidth)[0] || summaryText;
  const exportTimeLine =
    wrapTextLines(context, exportTime, titleTextMaxWidth)[0] || exportTime;
  context.fillText(summaryLine, padding, summaryY, titleTextMaxWidth);
  context.fillText(exportTimeLine, padding, exportTimeY, titleTextMaxWidth);

  if (shareQrImage && qrSize > 0) {
    const qrX = padding + contentWidth - qrSize;
    const qrY = cursorY + (titleBlockHeight - qrSize) / 2;
    context.drawImage(shareQrImage, qrX, qrY, qrSize, qrSize);
  }
  cursorY += titleBlockHeight + sectionGap;

  drawPanel(context, padding, cursorY, contentWidth, infoPanelHeight);
  context.fillStyle = COMPLETE_EXPORT_IMAGE_STYLE.titleColor;
  context.font = `700 22px ${fontFamily}`;
  const leftX = padding + cardPadding;
  const rightX = leftX + infoTextMaxWidth + infoColumnGap;
  context.fillText(
    String(labels.parameters ?? ""),
    leftX,
    cursorY + cardPadding,
  );
  context.fillText(String(labels.summary ?? ""), rightX, cursorY + cardPadding);

  context.fillStyle = COMPLETE_EXPORT_IMAGE_STYLE.textColor;
  context.font = `500 18px ${fontFamily}`;
  let leftY = cursorY + cardPadding + panelTitleHeight;
  parameterLines.forEach((line) => {
    context.fillText(line, leftX, leftY);
    leftY += infoLineHeight;
  });
  let rightY = cursorY + cardPadding + panelTitleHeight;
  summaryLines.forEach((line) => {
    context.fillText(line, rightX, rightY);
    rightY += infoLineHeight;
  });
  cursorY += infoPanelHeight;

  if (chartImage && chartPanelHeight > 0) {
    cursorY += sectionGap;
    drawPanel(context, padding, cursorY, contentWidth, chartPanelHeight);
    context.fillStyle = COMPLETE_EXPORT_IMAGE_STYLE.titleColor;
    context.font = `700 22px ${fontFamily}`;
    context.fillText(
      String(labels.chart ?? ""),
      padding + cardPadding,
      cursorY + cardPadding,
    );
    const imageX = padding + (contentWidth - chartDrawWidth) / 2;
    const imageY = cursorY + cardPadding + panelTitleHeight;
    context.drawImage(
      chartImage,
      imageX,
      imageY,
      chartDrawWidth,
      chartDrawHeight,
    );
    cursorY += chartPanelHeight;
  }

  cursorY += sectionGap;
  drawPanel(context, padding, cursorY, contentWidth, branchesPanelHeight);
  context.fillStyle = COMPLETE_EXPORT_IMAGE_STYLE.titleColor;
  context.font = `700 22px ${fontFamily}`;
  context.fillText(
    String(labels.branches ?? ""),
    padding + cardPadding,
    cursorY + cardPadding,
  );

  let rowY = cursorY + cardPadding + panelTitleHeight;
  branchRows.forEach((currentRow, rowIndex) => {
    const rowHeight = branchRowHeights[rowIndex];
    const cellWidths = branchRowCellWidths[rowIndex];
    let cardX = padding + cardPadding;
    currentRow.forEach((item, colIndex) => {
      const cellWidth = cellWidths[colIndex];
      const cardY = rowY;
      const { image, branch, index } = item;
      const scale = Math.min(1, cellWidth / image.width);
      const drawWidth = image.width * scale;
      const drawHeight = image.height * scale;

      context.fillStyle = "rgba(12, 18, 26, 0.95)";
      context.fillRect(cardX, cardY, cellWidth, rowHeight);
      context.strokeStyle = "rgba(141, 149, 162, 0.55)";
      context.lineWidth = 1;
      context.strokeRect(
        cardX + 0.5,
        cardY + 0.5,
        cellWidth - 1,
        rowHeight - 1,
      );

      context.fillStyle = COMPLETE_EXPORT_IMAGE_STYLE.dimTextColor;
      context.font = `600 15px ${fontFamily}`;
      const labelText = `${labels.branch} ${index + 1} | 1/${getBranchDenominatorToken(branch)} | ${getBranchPowerToken(branch)}`;
      const labelLines = wrapTextLines(context, labelText, cellWidth - 16);
      const firstLine = labelLines[0] || labelText;
      context.fillText(firstLine, cardX + 8, cardY + 6);

      const imageAreaHeight =
        rowHeight - labelAreaHeight - imageTopPadding - imageBottomPadding;
      const imageY =
        cardY +
        labelAreaHeight +
        imageTopPadding +
        (imageAreaHeight - drawHeight) / 2;
      context.drawImage(
        image,
        cardX + (cellWidth - drawWidth) / 2,
        imageY,
        drawWidth,
        drawHeight,
      );
      cardX += cellWidth + branchGap;
    });
    rowY += rowHeight + branchCardGapY;
  });
  cursorY += branchesPanelHeight;

  if (footerSections.length > 0) {
    cursorY += footnoteGap;
    context.save();
    context.fillStyle = COMPLETE_EXPORT_IMAGE_STYLE.dimTextColor;
    context.font = `500 ${footnoteFontSize}px ${fontFamily}`;
    context.textAlign = "center";
    context.textBaseline = "top";
    const centerX = padding + contentWidth / 2;
    let lineY = cursorY;
    footerSections.forEach((sectionLines, sectionIndex) => {
      sectionLines.forEach((line) => {
        context.fillText(line, centerX, lineY);
        lineY += footnoteLineHeight;
      });
      if (sectionIndex < footerSections.length - 1) {
        lineY += footnoteSectionGap;
      }
    });
    context.restore();
  }

  return canvasToBlob(canvas, "image/png");
}
