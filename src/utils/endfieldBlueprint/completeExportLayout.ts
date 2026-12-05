/**
 * 完整导出图的尺寸测量（一句话定位：先量一遍再画——每一块的排版高度、每行支路卡片的
 * 列宽、画布总高，全部在这里算出来）。
 *
 * 为什么单独拆：原来「量」和「画」交错在同一个函数里，170 行里一半是纯算术一半是
 * `fillRect / drawImage`，改配色和改排版要动同一段代码。拆开后绘制段只剩按顺序落笔，
 * 布局口径集中在一处。
 *
 * 纪律：这里的顺序与表达式必须与拆分前逐字一致——canvas 的换行测量依赖
 * `measureContext.font` 的当前值，调换顺序会得到不同的行数。
 */

import type { BranchBlueprint } from "./blueprintCore";
import type { CompleteExportLabels } from "./completeExportLabels";
import { COMPLETE_EXPORT_IMAGE_STYLE, wrapTextLines } from "./drawUtils";

/** 面板标题行高（参数/摘要/曲线/支路四块共用） */
const PANEL_TITLE_HEIGHT = 30;

/** 已转成图片的一条支路 */
export interface MeasuredBranchImage {
  image: HTMLImageElement;
  branch: BranchBlueprint;
  index: number;
}

export interface MeasureCompleteExportLayoutOptions {
  /** 画布宽度（已由调用方统一到 ≥1200） */
  canvasWidth: number;
  fontFamily: string;
  /** 信息区两列内容 */
  infoSections: {
    parameters: { label: string; value: string }[];
    summary: { label: string; value: string }[];
  };
  /** 精确曲线图；没有就跳过图表面板 */
  chartImage: HTMLImageElement | null;
  /** 已渲染好的支路图片，顺序即输入顺序 */
  branchImages: MeasuredBranchImage[];
  /** 有分享二维码时标题区更高 */
  hasShareQr: boolean;
  footnoteText: string;
  websiteText: string;
  labels: CompleteExportLabels;
}

export interface CompleteExportLayout {
  contentWidth: number;
  /** 标题区高度：带二维码 132，不带 98 */
  titleBlockHeight: number;
  panelTitleHeight: number;
  infoPanelHeight: number;
  infoColumnGap: number;
  infoTextMaxWidth: number;
  infoLineHeight: number;
  parameterLines: string[];
  summaryLines: string[];
  chartDrawWidth: number;
  chartDrawHeight: number;
  chartPanelHeight: number;
  /** 支路按行分组（每行最多 3 张） */
  branchRows: MeasuredBranchImage[][];
  /** 与 `branchRows` 同序的每格列宽 */
  branchRowCellWidths: number[][];
  branchRowHeights: number[];
  branchesPanelHeight: number;
  labelAreaHeight: number;
  imageTopPadding: number;
  imageBottomPadding: number;
  branchCardGapY: number;
  footerSections: string[][];
  footnoteGap: number;
  footnoteFontSize: number;
  footnoteLineHeight: number;
  footnoteSectionGap: number;
  canvasHeight: number;
}

/** 量出整张导出图的所有排版尺寸与画布总高 */
export function measureCompleteExportLayout({
  canvasWidth,
  fontFamily,
  infoSections,
  chartImage,
  branchImages,
  hasShareQr,
  footnoteText,
  websiteText,
}: MeasureCompleteExportLayoutOptions): CompleteExportLayout {
  const { padding, sectionGap, cardPadding, branchGap } =
    COMPLETE_EXPORT_IMAGE_STYLE;
  const contentWidth = canvasWidth - padding * 2;
  const panelTitleHeight = PANEL_TITLE_HEIGHT;
  const titleBlockHeight = hasShareQr ? 132 : 98;

  const measureCanvas = document.createElement("canvas");
  const measureContext = measureCanvas.getContext("2d");
  if (!measureContext) {
    throw new Error("Canvas 2D context is unavailable.");
  }
  measureContext.font = `500 18px ${fontFamily}`;
  const infoColumns = 2;
  const infoColumnGap = 16;
  const infoTextMaxWidth =
    (contentWidth - cardPadding * 2 - infoColumnGap) / infoColumns;
  const infoLineHeight = 24;
  const parameterLines = infoSections.parameters.flatMap((entry) =>
    wrapTextLines(
      measureContext,
      `${entry.label}: ${entry.value}`,
      infoTextMaxWidth - 8,
    ),
  );
  const summaryLines = infoSections.summary.flatMap((entry) =>
    wrapTextLines(
      measureContext,
      `${entry.label}: ${entry.value}`,
      infoTextMaxWidth - 8,
    ),
  );
  const infoBodyLines = Math.max(parameterLines.length, summaryLines.length);
  const infoPanelHeight =
    cardPadding * 2 + panelTitleHeight + infoBodyLines * infoLineHeight + 10;

  let chartDrawWidth = 0;
  let chartDrawHeight = 0;
  let chartPanelHeight = 0;
  if (chartImage) {
    const chartScale = Math.min(
      1,
      (contentWidth - cardPadding * 2) / chartImage.width,
    );
    chartDrawWidth = chartImage.width * chartScale;
    chartDrawHeight = chartImage.height * chartScale;
    chartPanelHeight = cardPadding * 2 + panelTitleHeight + chartDrawHeight;
  }

  const branchColumns = Math.max(1, Math.min(3, branchImages.length));
  const innerWidth = contentWidth - cardPadding * 2;
  const branchCardGapY = 16;
  const branchRows: MeasuredBranchImage[][] = [];
  let row: MeasuredBranchImage[] = [];
  for (const branchItem of branchImages) {
    row.push(branchItem);
    if (row.length === branchColumns) {
      branchRows.push(row);
      row = [];
    }
  }
  if (row.length > 0) {
    branchRows.push(row);
  }

  const branchRowCellWidths = branchRows.map((currentRow) => {
    const totalRowWidth = currentRow.reduce(
      (sum, { image }) => sum + image.width,
      0,
    );
    const rowGapTotal = Math.max(0, currentRow.length - 1) * branchGap;
    const availableWidth = innerWidth - rowGapTotal;
    return currentRow.map(
      ({ image }) => (availableWidth * image.width) / totalRowWidth,
    );
  });

  const labelAreaHeight = 30;
  const imageTopPadding = 12;
  const imageBottomPadding = 12;
  const branchRowHeights = branchRows.map((currentRow, rowIndex) => {
    const cellWidths = branchRowCellWidths[rowIndex];
    let maxHeight = 0;
    currentRow.forEach(({ image }, colIndex) => {
      const cellWidth = cellWidths[colIndex];
      const drawScale = Math.min(1, cellWidth / image.width);
      const drawHeight = image.height * drawScale;
      const cardHeight =
        labelAreaHeight + imageTopPadding + drawHeight + imageBottomPadding;
      maxHeight = Math.max(maxHeight, cardHeight);
    });
    return maxHeight;
  });

  const branchesPanelHeight =
    cardPadding * 2 +
    panelTitleHeight +
    branchRowHeights.reduce((sum, h) => sum + h, 0) +
    Math.max(0, branchRowHeights.length - 1) * branchCardGapY;

  const footnoteFontSize = 18;
  const footerSectionGap = 6;
  measureContext.font = `500 ${footnoteFontSize}px ${fontFamily}`;
  const footerSourceTexts = [footnoteText, websiteText].filter(
    (text): text is string => Boolean(text),
  );
  const footerSections = footerSourceTexts.map((text) =>
    wrapTextLines(measureContext, text, contentWidth - 32),
  );
  measureContext.font = `500 18px ${fontFamily}`;
  const footnoteLineHeight = footnoteFontSize + 1;
  const footerHeight =
    footerSections.reduce(
      (sum, lines) => sum + lines.length * footnoteLineHeight,
      0,
    ) +
    Math.max(0, footerSections.length - 1) * footerSectionGap;
  const footnoteGap = footerSections.length > 0 ? 12 : 0;

  let canvasHeight = padding + titleBlockHeight + sectionGap + infoPanelHeight;
  if (chartPanelHeight > 0) {
    canvasHeight += sectionGap + chartPanelHeight;
  }
  canvasHeight += sectionGap + branchesPanelHeight;
  const footnoteBottomPadding = footerSections.length > 0 ? 12 : padding;
  if (footerSections.length > 0) {
    canvasHeight += footnoteGap + footerHeight;
  }
  canvasHeight += footnoteBottomPadding;
  canvasHeight = Math.ceil(canvasHeight);

  return {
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
    footnoteSectionGap: footerSectionGap,
    canvasHeight,
  };
}
