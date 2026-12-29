/**
 * 自定义震荡池区块（一句话定位：每条池的满速带示意 + 零头支路图 + 单条导出）。
 *
 * 为什么单独拆：这块原本也是组件里一整段约 140 行的 JSX，输入只有已经折算好的
 * `PoolDiagramRow[]` 与缩放控制；抽出来后父层不必再关心池行的画法。
 */

import Icon from "../../ui/Icon";
import BlueprintBranch from "./BlueprintBranch";
import type { DiagramTranslate, DiagramViewMode } from "./diagramTypes";
import type { ZoomControls } from "./OscillatingDiagramSection";
import PoolBandDiagram from "./PoolBandDiagram";
import type { PoolDiagramRow } from "./poolDiagramRows";
import SimpleBranch from "./SimpleBranch";

export interface PoolDiagramSectionProps {
  t: DiagramTranslate;
  locale: string;
  rows: PoolDiagramRow[];
  /** 池子单独一份模式，跟随全局切换但可单独改 */
  mode: DiagramViewMode;
  onModeChange: (mode: DiagramViewMode) => void;
  zoomControls: ZoomControls;
  /** 导出单条池支路的蓝图 JSON */
  onExportBlueprint: (row: PoolDiagramRow) => void;
}

export default function PoolDiagramSection({
  t,
  locale,
  rows,
  mode,
  onModeChange,
  zoomControls,
  onExportBlueprint,
}: PoolDiagramSectionProps) {
  const {
    zoom,
    handleWheel,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
  } = zoomControls;
  if (rows.length === 0) return null;

  return (
    <div className="border border-endfield-gray-light bg-endfield-gray/20">
      <div className="flex flex-wrap items-center gap-2 p-3 border-b border-endfield-gray-light bg-endfield-gray/50">
        <Icon name="insights" className="text-endfield-yellow" />
        <span className="text-sm text-endfield-text uppercase">
          {t("oscPool")}:
        </span>
        <span className="text-sm font-bold text-endfield-text-light">
          {rows.reduce((sum, row) => sum + row.watt, 0).toFixed(0)}w
        </span>
        <span className="text-xs text-endfield-text/70 flex flex-wrap items-center gap-x-1 gap-y-0.5">
          <span>(</span>
          {rows.map((row, index) => (
            <span key={row.id} className="inline-flex items-center gap-1">
              {index > 0 ? (
                <span className="text-endfield-text/50">+</span>
              ) : null}
              {row.bands > 0 ? (
                <span>
                  {row.fullBands} {t("oscPoolGenerators")}（I+T）·
                  {row.bandWatt.toFixed(0)}w
                </span>
              ) : null}
              {row.remainderDenominator != null ? (
                <span>
                  {row.remainderActualPerMin.toFixed(2)}
                  {t("itemPerMin")} ·{" "}
                  {row.branch?.requiresLimiter === true && (
                    <>
                      {t("gateShort")} {String(row.branch.limiterSpeed)}/
                      {t("itemPerMin")} ·{" "}
                    </>
                  )}
                  1/{row.remainderDenominator} · {row.remainderWatt.toFixed(0)}w
                </span>
              ) : null}
            </span>
          ))}
          <span>)</span>
        </span>
        <span className="text-sm font-bold text-endfield-text-light">
          · {t("diagramDevices")}{" "}
          {rows.reduce((sum, row) => sum + row.deviceCost, 0)}
        </span>
        <div className="ml-auto inline-flex border border-endfield-gray-light bg-endfield-gray/80">
          <button
            type="button"
            onClick={() => onModeChange("blueprint")}
            className={`px-2 py-1 text-xs transition-colors ${
              mode === "blueprint"
                ? "text-endfield-yellow bg-endfield-yellow/10"
                : "text-endfield-text-light hover:text-endfield-yellow"
            }`}
          >
            {t("blueprintMode")}
          </button>
          <button
            type="button"
            onClick={() => onModeChange("simple")}
            className={`px-2 py-1 text-xs border-l border-endfield-gray-light transition-colors ${
              mode === "simple"
                ? "text-endfield-yellow bg-endfield-yellow/10"
                : "text-endfield-text-light hover:text-endfield-yellow"
            }`}
          >
            {t("simpleMode")}
          </button>
        </div>
      </div>
      <div className="p-2 sm:p-3 flex flex-wrap gap-4">
        {rows.map((row) => {
          const branch = row.branch;
          return (
            <div
              key={row.id}
              className={
                mode === "blueprint"
                  ? "relative min-w-[min(100%,360px)] pb-8"
                  : "relative min-w-[min(100%,320px)] pb-8"
              }
              style={mode === "blueprint" ? { zoom } : undefined}
            >
              {row.bands > 0 ? (
                <div className="mb-2">
                  <PoolBandDiagram
                    ports={row.bandPorts}
                    splitters={row.bandSplitters}
                    generators={row.bands}
                    watt={row.bandWatt}
                    perMinute={row.bandPerMinute}
                  />
                </div>
              ) : null}
              {!branch ? (
                <div className="p-2 text-xs text-endfield-text/70">
                  {row.bandsSummary} · {row.watt.toFixed(0)}w
                </div>
              ) : mode === "blueprint" ? (
                <BlueprintBranch
                  branch={branch}
                  zoom={zoom}
                  onWheelZoom={handleWheel}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                />
              ) : (
                <SimpleBranch
                  branch={branch}
                  t={t}
                  locale={locale}
                  showFuelLabel
                />
              )}
              {branch ? (
                <div className="absolute bottom-2 right-2 z-10">
                  <button
                    type="button"
                    onClick={() => onExportBlueprint(row)}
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
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
