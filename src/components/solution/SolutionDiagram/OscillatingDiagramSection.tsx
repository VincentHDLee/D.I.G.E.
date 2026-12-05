/**
 * 震荡支路区块（一句话定位：表头汇总条 + 每条支路的蓝图/简化图）。
 *
 * 为什么单独拆：这一段是组件里最大的一块 JSX（约 200 行），但它只做展示与两个按钮，
 * 输入全是父层算好的读数。搬成组件后父层只剩编排，区块本身也能单独调整样式。
 */

import type { OscillatingBranch, SolutionResult } from "../../../types/calc";
import { FUEL_OPTIONS, SECONDARY_FUEL_OPTIONS } from "../../../utils/constants";
import Icon from "../../ui/Icon";
import BlueprintBranch from "./BlueprintBranch";
import type {
  DiagramFuelRef,
  DiagramTranslate,
  DiagramViewMode,
} from "./diagramTypes";
import SimpleBranch from "./SimpleBranch";
import type { BlueprintZoom } from "./useBlueprintZoom";

/** 蓝图缩放：区块只消费读数与四个手势回调，不需要 setZoom */
export type ZoomControls = Pick<
  BlueprintZoom,
  | "zoom"
  | "handleWheel"
  | "handleTouchStart"
  | "handleTouchMove"
  | "handleTouchEnd"
>;

export interface OscillatingDiagramSectionProps {
  t: DiagramTranslate;
  locale: string;
  solution: SolutionResult;
  oscillating: OscillatingBranch[];
  oscillatingFuel?: DiagramFuelRef | null;
  hasOscillating: boolean;
  /** 表头是否需要标注每种燃料 */
  multipleFuels: boolean;
  /** 表头燃料文案（单燃料给名字，多燃料给「1×A + 1×B」） */
  headerFuelLabel: string;
  /** 方案设备合计 */
  totalDeviceCount: number;
  mode: DiagramViewMode;
  onModeChange: (mode: DiagramViewMode) => void;
  /** 只有蓝图模式且有支路时才显示导出按钮 */
  canExport: boolean;
  onOpenExport: () => void;
  zoomControls: ZoomControls;
}

export default function OscillatingDiagramSection({
  t,
  locale,
  solution,
  oscillating,
  oscillatingFuel,
  hasOscillating,
  multipleFuels,
  headerFuelLabel,
  totalDeviceCount,
  mode,
  onModeChange,
  canExport,
  onOpenExport,
  zoomControls,
}: OscillatingDiagramSectionProps) {
  const {
    zoom,
    handleWheel,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
  } = zoomControls;

  return (
    <div className="border border-endfield-gray-light bg-endfield-gray/30">
      <div className="flex flex-wrap items-center gap-2 p-3 border-b border-endfield-gray-light bg-endfield-gray/50">
        <Icon name="electric_bolt" className="text-endfield-yellow" />
        <span className="text-sm text-endfield-text uppercase">
          {t("oscillatingShort")}:
        </span>
        {!hasOscillating || !multipleFuels ? (
          <span className="text-sm font-bold text-endfield-text-light">
            {hasOscillating ? oscillating.length : 0}
          </span>
        ) : null}
        {hasOscillating ? (
          <>
            <span className="text-sm text-endfield-text">
              {multipleFuels ? (
                headerFuelLabel
              ) : (
                <>
                  x{" "}
                  {headerFuelLabel ||
                    oscillatingFuel?.name?.[locale] ||
                    oscillatingFuel?.name?.en ||
                    solution.fuel?.name?.[locale] ||
                    solution.fuel?.name?.en}
                </>
              )}
            </span>
            <span className="text-sm text-endfield-text">=</span>
            <span className="text-sm font-bold text-endfield-text-light">
              {oscillating.reduce((sum, b) => sum + b.power, 0).toFixed(0)}w
            </span>
            <span className="text-xs text-endfield-text/70 flex flex-wrap items-center gap-x-1 gap-y-0.5">
              <span>(</span>
              {oscillating.map((b, i) => {
                const limited =
                  Boolean(b.requiresLimiter) && b.limiterSpeed != null;
                const branchFuelId =
                  b.fuelId || oscillatingFuel?.id || solution.fuel?.id;
                const showBranchFuel =
                  Boolean(solution.isMixed) ||
                  (Boolean(b.fuelId) &&
                    oscillatingFuel?.id != null &&
                    b.fuelId !== oscillatingFuel.id);
                const branchFuelMeta = branchFuelId
                  ? FUEL_OPTIONS.find((f) => f.id === branchFuelId) ||
                    SECONDARY_FUEL_OPTIONS.find((f) => f.id === branchFuelId)
                  : undefined;
                const branchFuelLabel = branchFuelMeta
                  ? branchFuelMeta.name?.[locale] || branchFuelMeta.name?.en
                  : branchFuelId;
                return (
                  <span
                    key={`${b.denominator}-${b.power}-${i}`}
                    className="inline-flex items-center gap-0.5"
                  >
                    {i > 0 ? (
                      <span className="text-endfield-text/50">+</span>
                    ) : null}
                    <span
                      className={
                        limited
                          ? "text-endfield-yellow font-semibold"
                          : undefined
                      }
                    >
                      {b.power.toFixed(0)}w
                    </span>
                    {showBranchFuel && branchFuelLabel ? (
                      <span className="text-[10px] leading-none text-endfield-text-light/80 border border-endfield-gray-light px-1 py-0.5 rounded-sm whitespace-nowrap">
                        {branchFuelLabel}
                      </span>
                    ) : null}
                    {limited ? (
                      <span className="text-[10px] leading-none text-endfield-yellow border border-endfield-yellow/50 bg-endfield-yellow/10 px-1 py-0.5 rounded-sm whitespace-nowrap">
                        {t("gateShort")} {b.limiterSpeed}/{t("itemPerMin")}
                      </span>
                    ) : null}
                  </span>
                );
              })}
              <span>)</span>
              <span className="text-sm font-bold text-endfield-text-light">
                · {t("diagramDevices")} {totalDeviceCount}
              </span>
            </span>
          </>
        ) : (
          <>
            <span className="text-sm text-endfield-text">=</span>
            <span className="text-sm font-bold text-endfield-text-light">
              0w
            </span>
          </>
        )}
        <div className="ml-auto flex items-center gap-2">
          <div className="inline-flex border border-endfield-gray-light bg-endfield-gray/80">
            <button
              type="button"
              disabled={!hasOscillating}
              onClick={() => onModeChange("blueprint")}
              className={`px-2 py-1 text-xs transition-colors ${
                !hasOscillating
                  ? "text-endfield-text/40 cursor-not-allowed"
                  : mode === "blueprint"
                    ? "text-endfield-yellow bg-endfield-yellow/10"
                    : "text-endfield-text-light hover:text-endfield-yellow"
              }`}
            >
              {t("blueprintMode")}
            </button>
            <button
              type="button"
              disabled={!hasOscillating}
              onClick={() => onModeChange("simple")}
              className={`px-2 py-1 text-xs border-l border-endfield-gray-light transition-colors ${
                !hasOscillating
                  ? "text-endfield-text/40 cursor-not-allowed"
                  : mode === "simple"
                    ? "text-endfield-yellow bg-endfield-yellow/10"
                    : "text-endfield-text-light hover:text-endfield-yellow"
              }`}
            >
              {t("simpleMode")}
            </button>
          </div>
        </div>
      </div>

      {hasOscillating ? (
        <div className="relative">
          {canExport && (
            <div className="absolute bottom-2 right-2 z-10">
              <button
                type="button"
                onClick={onOpenExport}
                className="inline-flex items-center gap-1.5 px-2 py-1 text-xs border border-endfield-gray-light text-endfield-text-light bg-endfield-gray/90 hover:text-endfield-yellow hover:border-endfield-yellow transition-colors"
                title={t("exportBlueprintJson")}
                aria-label={t("exportBlueprintJson")}
              >
                <Icon name="download" className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {t("exportBlueprintJson")}
                </span>
              </button>
            </div>
          )}

          <div
            className={`flex gap-3 p-2 sm:p-3 ${
              mode === "simple" ? "flex-col" : "flex-wrap justify-center"
            }`}
          >
            {oscillating.map((branch, idx) => (
              <div
                key={`${branch.denominator}-${branch.power}-${
                  branch.phaseOffsetCells ?? 0
                }-${idx}`}
                className={
                  mode === "simple" ? "w-full" : "min-w-[min(100%,360px)]"
                }
                style={mode === "blueprint" ? { zoom } : undefined}
              >
                {mode === "simple" ? (
                  <SimpleBranch
                    branch={branch}
                    t={t}
                    locale={locale}
                    showFuelLabel={
                      Boolean(solution.isMixed) ||
                      Boolean(
                        branch.fuelId &&
                          oscillatingFuel?.id &&
                          branch.fuelId !== oscillatingFuel.id,
                      )
                    }
                  />
                ) : (
                  <BlueprintBranch
                    branch={branch}
                    zoom={zoom}
                    onWheelZoom={handleWheel}
                    onTouchStart={handleTouchStart}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="p-2 sm:p-3 text-xs text-endfield-text/70">
          {t("noOscillatingBranchHint")}
        </div>
      )}
    </div>
  );
}
