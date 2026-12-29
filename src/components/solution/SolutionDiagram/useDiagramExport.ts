/**
 * 流程图的导出链路（一句话定位：单支 PNG / 单支 JSON / 整包 zip / 完整图四条导出路径，
 * 连同导出提示、预览弹层与导出弹层的状态，一起收进一个 hook）。
 *
 * 为什么单独拆：这四条路径加各自的状态原本占组件近 300 行，且与画图无关——
 * 组件只该绑事件。导出需要的东西（方案、参数、当前支路、文案函数、语言）全部显式传入，
 * 不读组件闭包里的其它状态。
 *
 * 与 `useBlueprintZoom` 同一手法：组件侧调用点零改动，只是把实现搬走。
 */

import { useCallback, useRef, useState } from "react";
import type {
  CalcParams,
  OscillatingBranch,
  SolutionResult,
} from "../../../types/calc";
import type { FeedMode } from "../../../types/feedMode";
import { describeBranch as describeBranchText } from "../../../utils/branchDescription";
import {
  buildEndfieldBlueprintPng,
  buildEndfieldCompleteImage,
  downloadEndfieldBlueprint,
  downloadEndfieldBlueprintZip,
} from "../../../utils/endfieldBlueprint";
import { reportError } from "../../../utils/reportError";
import { buildShareUrl, shareParamsForMode } from "../../../utils/shareParams";
import type { DiagramTranslate } from "./diagramTypes";
import { buildCompleteExportLabelBundle } from "./exportLabels";
import { branchExportTokens, branchesPowerToken } from "./exportNaming";
import type { PoolDiagramRow } from "./poolDiagramRows";

/** 导出的四类提示各自的作用域名，写进上报上下文 */
const SCOPE_JSON = "blueprint";
const SCOPE_PNG = "blueprint-png";
const SCOPE_ZIP = "blueprint-zip";
const SCOPE_COMPLETE = "blueprint-complete";
const SCOPE_POOL = "blueprint-pool";

export interface UseDiagramExportOptions {
  /** 当前方案；没有方案时不进导出 */
  solution: SolutionResult | null;
  /** 当前输入参数（分享链接与完整图的参数区都用它） */
  params: CalcParams;
  feedMode: FeedMode;
  /** 已归一化的震荡支路（null 已由调用方折成空数组） */
  oscillating: OscillatingBranch[];
  t: DiagramTranslate;
  /** 名称表按当前界面语言生成 */
  locale: string;
}

export interface DiagramExport {
  /** 导出结果提示（"已导出" / "导出失败"），与分享提示同一条 toast */
  toast: string;
  toastVisible: boolean;
  /** 打开 / 关闭导出弹层 */
  exportModalOpen: boolean;
  openExportModal: () => void;
  closeExportModal: () => void;
  /** 图片预览弹层 */
  imagePreviewOpen: boolean;
  imagePreviewBlob: Blob | null;
  imagePreviewFileName: string;
  imagePreviewTitle: string;
  closeImagePreview: () => void;
  /** 完整图正在绘制（按钮显示进度） */
  preparingCompleteImage: boolean;
  /** 导出单条支路的蓝图 JSON */
  exportSingleBranch: (branchIndex: number) => void;
  /** 导出单条支路的蓝图 PNG，并打开预览 */
  exportSingleBranchPng: (branchIndex: number) => Promise<void>;
  /** 把全部支路打成 zip（含 PNG，不含参数与精确曲线） */
  exportAllBranchesZip: () => Promise<void>;
  /** 导出整张完整图（参数 + 摘要 + 支路 + 曲线）并打开预览 */
  exportCompleteImage: () => Promise<void>;
  /** 导出单条自定义池支路的蓝图 JSON */
  exportPoolBranch: (row: PoolDiagramRow) => void;
}

export function useDiagramExport({
  solution,
  params,
  feedMode,
  oscillating,
  t,
  locale,
}: UseDiagramExportOptions): DiagramExport {
  const [toast, setToast] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimer = useRef<{ hide?: number; clear?: number }>({});
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false);
  const [resumeExportModalOnPreviewClose, setResumeExportModalOnPreviewClose] =
    useState(false);
  const [imagePreviewBlob, setImagePreviewBlob] = useState<Blob | null>(null);
  const [imagePreviewFileName, setImagePreviewFileName] = useState("");
  const [imagePreviewTitle, setImagePreviewTitle] = useState("");
  const [preparingCompleteImage, setPreparingCompleteImage] = useState(false);

  /** 导出提示：1.6s 收可见、1.9s 清文案，两次计时互不覆盖 */
  const showToast = useCallback((message: string) => {
    if (toastTimer.current.hide) window.clearTimeout(toastTimer.current.hide);
    if (toastTimer.current.clear) window.clearTimeout(toastTimer.current.clear);
    setToast(message);
    setToastVisible(true);
    toastTimer.current.hide = window.setTimeout(
      () => setToastVisible(false),
      1600,
    );
    toastTimer.current.clear = window.setTimeout(() => setToast(""), 1900);
  }, []);

  const openExportModal = useCallback(() => {
    setExportModalOpen(true);
  }, []);

  const closeExportModal = useCallback(() => {
    setExportModalOpen(false);
    setResumeExportModalOnPreviewClose(false);
  }, []);

  const openImagePreview = useCallback(
    ({
      blob,
      fileName,
      title,
    }: {
      blob: Blob;
      fileName?: string;
      title?: string;
    }) => {
      if (!blob) return;
      setImagePreviewBlob(blob);
      setImagePreviewFileName(fileName || "");
      setImagePreviewTitle(title || t("completeImagePreviewTitle"));
      setImagePreviewOpen(true);
    },
    [t],
  );

  /** 关预览后若原先是从导出弹层点进来的，把弹层恢复回来 */
  const closeImagePreview = useCallback(() => {
    setImagePreviewOpen(false);
    setImagePreviewBlob(null);
    setImagePreviewFileName("");
    setImagePreviewTitle("");
    if (resumeExportModalOnPreviewClose) {
      setExportModalOpen(true);
      setResumeExportModalOnPreviewClose(false);
    }
  }, [resumeExportModalOnPreviewClose]);

  const exportSingleBranch = useCallback(
    (branchIndex: number) => {
      const branch = oscillating?.[branchIndex];
      if (!branch) return;
      try {
        const { denominatorToken, powerToken } = branchExportTokens(branch);
        downloadEndfieldBlueprint(branch, {
          filename: `dige_branch_${branchIndex + 1}_1_${denominatorToken}_${powerToken}_blueprint.json`,
        });
        showToast(t("blueprintExported"));
      } catch (error) {
        reportError(SCOPE_JSON, error);
        showToast(t("shareFailed"));
      }
    },
    [oscillating, showToast, t],
  );

  const exportSingleBranchPng = useCallback(
    async (branchIndex: number) => {
      const branch = oscillating?.[branchIndex];
      if (!branch) return;
      try {
        const { denominatorToken, powerToken } = branchExportTokens(branch);
        const { fileName, blob } = await buildEndfieldBlueprintPng(branch, {
          filename: `dige_branch_${branchIndex + 1}_1_${denominatorToken}_${powerToken}.png`,
          branchLabel: `${t("branch")} ${branchIndex + 1}`,
          describeBranch: (target) => describeBranchText(target, t),
        });
        openImagePreview({
          blob,
          fileName,
          title: `${t("branch")} ${branchIndex + 1} PNG`,
        });
        setResumeExportModalOnPreviewClose(true);
        setExportModalOpen(false);
        showToast(t("blueprintExported"));
      } catch (error) {
        reportError(SCOPE_PNG, error);
        showToast(t("shareFailed"));
      }
    },
    [openImagePreview, oscillating, t, showToast],
  );

  const exportAllBranchesZip = useCallback(async () => {
    if (!Array.isArray(oscillating) || oscillating.length === 0) return;
    try {
      const powerToken = branchesPowerToken(oscillating);
      await downloadEndfieldBlueprintZip(oscillating, {
        filename: `dige_branches_all_${oscillating.length}_${powerToken}.zip`,
        includePng: true,
        includeParams: false,
        includePreciseChart: false,
        describeBranch: (target) => describeBranchText(target, t),
      });
      setExportModalOpen(false);
      showToast(t("blueprintExported"));
    } catch (error) {
      reportError(SCOPE_ZIP, error);
      showToast(t("shareFailed"));
    }
  }, [oscillating, showToast, t]);

  const exportCompleteImage = useCallback(async () => {
    if (!Array.isArray(oscillating) || oscillating.length === 0) return;
    try {
      setPreparingCompleteImage(true);
      const powerToken = branchesPowerToken(oscillating);
      const shareUrl = buildShareUrl(shareParamsForMode(params, feedMode));
      const { chartLabels, completeLabels } = buildCompleteExportLabelBundle({
        t,
        locale,
      });

      const { fileName, blob } = await buildEndfieldCompleteImage(oscillating, {
        filename: `dige_export_full_${oscillating.length}_${powerToken}.png`,
        params,
        shareUrl: shareUrl ?? undefined,
        solution: solution ?? undefined,
        targetPower: Number(params?.targetPower),
        chartLabels,
        completeLabels,
        describeBranch: (target) => describeBranchText(target, t),
      });
      openImagePreview({
        blob,
        fileName,
        title: t("completeImagePreviewTitle"),
      });
      setResumeExportModalOnPreviewClose(true);
      setExportModalOpen(false);
    } catch (error) {
      reportError(SCOPE_COMPLETE, error);
      showToast(t("shareFailed"));
    } finally {
      setPreparingCompleteImage(false);
    }
  }, [
    feedMode,
    locale,
    openImagePreview,
    oscillating,
    params,
    solution,
    t,
    showToast,
  ]);

  const exportPoolBranch = useCallback(
    (row: PoolDiagramRow) => {
      if (!row.branch) return;
      try {
        downloadEndfieldBlueprint(row.branch, {
          filename: `dige_pool_${row.id}_1_${row.branch.denominator}.json`,
        });
        showToast(t("blueprintExported"));
      } catch (error) {
        reportError(SCOPE_POOL, error);
      }
    },
    [showToast, t],
  );

  return {
    toast,
    toastVisible,
    exportModalOpen,
    openExportModal,
    closeExportModal,
    imagePreviewOpen,
    imagePreviewBlob,
    imagePreviewFileName,
    imagePreviewTitle,
    closeImagePreview,
    preparingCompleteImage,
    exportSingleBranch,
    exportSingleBranchPng,
    exportAllBranchesZip,
    exportCompleteImage,
    exportPoolBranch,
  };
}
