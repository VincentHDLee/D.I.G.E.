import { useEffect, useMemo, useState } from "react";
import { useI18n } from "../../../i18n";
import type { CalcParams, SolutionResult } from "../../../types/calc";
import type { FeedMode } from "../../../types/feedMode";
import ShareStatusToast from "../../overlays/ShareStatusToast";
import Icon from "../../ui/Icon";
import ImagePreviewModal from "../../ui/ImagePreview/ImagePreviewModal";
import BlueprintExportModal from "./BlueprintExportModal";
import BlueprintLegend from "./BlueprintLegend";
import DiagramConfig from "./DiagramConfig";
import {
  buildOscillatingHeaderLabel,
  oscillatingHasMultipleFuels,
  sumOscillatingDeviceCount,
} from "./diagramSummary";
import type { DiagramViewMode } from "./diagramTypes";
import OscillatingDiagramSection from "./OscillatingDiagramSection";
import PoolDiagramSection from "./PoolDiagramSection";
import { buildPoolDiagramRows } from "./poolDiagramRows";
import SimpleLegend from "./SimpleLegend";
import { useBlueprintZoom } from "./useBlueprintZoom";
import { useDiagramExport } from "./useDiagramExport";

export interface SolutionDiagramProps {
  feedMode: FeedMode;
  solution: SolutionResult | null;
  params: CalcParams;
}

/**
 * 流程图（蓝图 / 简化两套画法 + 三种导出）。
 *
 * 这一层只剩编排：状态、两个 useMemo 读数与 JSX。
 *  ① 读数与设备计数在 `diagramSummary.ts`（纯函数）
 *  ② 自定义池折算在 `poolDiagramRows.ts`（纯函数）
 *  ③ 四条导出路径与弹层状态在 `useDiagramExport`（hook）
 *  ④ 两个区块各自成组件，缩放手势在 `useBlueprintZoom`
 */
export default function SolutionDiagram({
  feedMode,
  solution,
  params,
}: SolutionDiagramProps) {
  const { t, locale } = useI18n();
  const [mode, setMode] = useState<DiagramViewMode>("blueprint");
  /** 自定义震荡池单独一份模式，跟随全局切换，但可单独改 */
  const [poolMode, setPoolMode] = useState<DiagramViewMode>("blueprint");
  // 全局模式切换时，池子模式跟着走（之后仍可单独改）
  useEffect(() => {
    setPoolMode(mode);
  }, [mode]);

  /** 蓝图缩放与双指捏合（逻辑在 useBlueprintZoom，这里只做绑定） */
  const {
    zoom: blueprintZoom,
    setZoom: setBlueprintZoom,
    handleWheel: handleBlueprintWheel,
    handleTouchStart: handleBlueprintTouchStart,
    handleTouchMove: handleBlueprintTouchMove,
    handleTouchEnd: handleBlueprintTouchEnd,
  } = useBlueprintZoom({ mode });

  useEffect(() => {
    if (mode !== "blueprint") setBlueprintZoom(1);
  }, [mode, setBlueprintZoom]);

  const oscillating = solution?.oscillating ?? [];
  const oscillatingFuel = solution?.oscillatingFuel;
  const inputSourceId = solution?.inputSourceId;
  const excludeBelt = solution?.excludeBelt;
  const showPackerWarning = inputSourceId === "packer";
  const showExcludeBeltWarning = excludeBelt === false;
  const hasOscillating = Array.isArray(oscillating) && oscillating.length > 0;

  const {
    toast: exportToast,
    toastVisible: exportToastVisible,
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
  } = useDiagramExport({ solution, params, feedMode, oscillating, t, locale });

  /** 按分支燃料聚合表头文案，避免混合方案误显示「N × 单一 oscillatingFuel」 */
  const oscillatingHeaderFuelLabel = useMemo(
    () =>
      buildOscillatingHeaderLabel(
        { oscillating, oscillatingFuel, fuel: solution?.fuel },
        locale,
      ),
    [locale, oscillating, oscillatingFuel, solution?.fuel],
  );

  const oscillatingHasMultipleFuelsFlag = useMemo(
    () =>
      oscillatingHasMultipleFuels({
        oscillating,
        oscillatingFuel,
        fuel: solution?.fuel,
        isMixed: solution?.isMixed,
      }),
    [oscillating, oscillatingFuel, solution?.fuel, solution?.isMixed],
  );

  /** 自定义震荡池：每条按吸附后的分母出一支图 */
  const poolRows = useMemo(
    () =>
      buildPoolDiagramRows({
        oscPools: params.oscPools,
        fuelOverrides: params.fuelOverrides,
        excludeItemGateLimiter: params.excludeItemGateLimiter,
        factoryRegion: params.factoryRegion,
        excludeBelt: Boolean(solution?.excludeBelt),
        t,
      }),
    [
      params.oscPools,
      params.fuelOverrides,
      params.excludeItemGateLimiter,
      params.factoryRegion,
      solution?.excludeBelt,
      t,
    ],
  );

  const canExportBlueprint = mode === "blueprint" && hasOscillating;

  /** 方案设备占用：每支 取货口1 + 存货口2 + 热能池1 + 分流器/汇流器各1 */
  const totalDeviceCount = useMemo(
    () => sumOscillatingDeviceCount(oscillating),
    [oscillating],
  );

  if (!solution) {
    return (
      <div className="h-32 flex items-center justify-center text-endfield-text text-sm">
        {t("noSolutionData")}
      </div>
    );
  }

  const zoomControls = {
    zoom: blueprintZoom,
    handleWheel: handleBlueprintWheel,
    handleTouchStart: handleBlueprintTouchStart,
    handleTouchMove: handleBlueprintTouchMove,
    handleTouchEnd: handleBlueprintTouchEnd,
  };

  return (
    <div className="space-y-2 sm:space-y-3 notranslate" translate="no">
      {showPackerWarning && (
        <div className="p-2.5 bg-red-900/20 border border-red-900/50 text-sm text-red-300 flex items-center gap-2">
          <Icon name="warning" />
          <span>{t("inputWarningPacker")}</span>
        </div>
      )}

      {showExcludeBeltWarning && (
        <div className="p-2.5 bg-red-900/20 border border-red-900/50 text-sm text-red-300 flex items-center gap-2">
          <Icon name="warning" />
          <span>{t("excludeBeltWarning")}</span>
        </div>
      )}

      <DiagramConfig solution={solution} locale={locale} />

      <OscillatingDiagramSection
        t={t}
        locale={locale}
        solution={solution}
        oscillating={oscillating}
        oscillatingFuel={oscillatingFuel}
        hasOscillating={hasOscillating}
        multipleFuels={oscillatingHasMultipleFuelsFlag}
        headerFuelLabel={oscillatingHeaderFuelLabel}
        totalDeviceCount={totalDeviceCount}
        mode={mode}
        onModeChange={setMode}
        canExport={canExportBlueprint}
        onOpenExport={openExportModal}
        zoomControls={zoomControls}
      />

      {/* 第三行：自定义震荡池（用户自选的电池 + 预算，复用震荡支路画法） */}
      {poolRows.length > 0 ? (
        <PoolDiagramSection
          t={t}
          locale={locale}
          rows={poolRows}
          mode={poolMode}
          onModeChange={setPoolMode}
          zoomControls={zoomControls}
          onExportBlueprint={exportPoolBranch}
        />
      ) : null}

      {hasOscillating && (
        <div className="border border-endfield-gray-light bg-endfield-gray/20 p-3 sm:p-4 space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="text-xs font-bold text-endfield-text uppercase tracking-widest">
                {t("diagramLegend")}
              </div>
              <div className="text-[10px] sm:text-xs text-endfield-text/60">
                {mode === "blueprint" ? t("blueprintMode") : t("simpleMode")}
              </div>
            </div>
            {mode === "blueprint" ? (
              <BlueprintLegend t={t} />
            ) : (
              <SimpleLegend t={t} />
            )}
          </div>

          <div className="pt-3 border-t border-endfield-gray-light/70">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="text-xs font-bold text-endfield-text uppercase tracking-widest">
                {t("diagramTutorial")}
              </div>
              <div className="text-[10px] sm:text-xs text-endfield-text/60">
                {mode === "blueprint" ? t("blueprintMode") : t("simpleMode")}
              </div>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-xs text-endfield-text/80">
              <li>{t("diagramTutorialStep1")}</li>
              <li>{t("diagramTutorialStep2")}</li>
              <li>
                {mode === "blueprint"
                  ? t("diagramTutorialBlueprint")
                  : t("diagramTutorialSimple")}
              </li>
              <li>{t("diagramTutorialStep4")}</li>
            </ol>
          </div>
        </div>
      )}

      <BlueprintExportModal
        show={Boolean(hasOscillating && exportModalOpen)}
        t={t}
        branches={oscillating ?? []}
        onClose={closeExportModal}
        onExportJson={exportSingleBranch}
        onExportPng={exportSingleBranchPng}
        onExportAllZip={exportAllBranchesZip}
        onExportCompleteImage={exportCompleteImage}
        preparingCompleteImage={preparingCompleteImage}
      />

      <ImagePreviewModal
        show={imagePreviewOpen}
        onClose={closeImagePreview}
        blob={imagePreviewBlob}
        fileName={imagePreviewFileName}
        title={imagePreviewTitle}
      />

      <ShareStatusToast message={exportToast} visible={exportToastVisible} />
    </div>
  );
}
