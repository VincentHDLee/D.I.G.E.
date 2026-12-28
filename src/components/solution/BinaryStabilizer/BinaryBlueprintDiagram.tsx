/**
 * 二进制稳流·蓝图示意（一句话定位：**按文档示例复刻 24/25 阻塞限流器与
 * 均匀二进制本体的二维摆放**）。
 *
 * 仅示意：图块来自本站 `/svg`；页面还在底部给出 1/3 相位对齐、4n 卡 1s 与
 * 半速输入的文字/图示补充，但不改计算器口径；
 * 不调用或修改震荡算法的 `SolutionDiagram` / `buildBranchBlueprint` / `FactoryDesigner`。
 */

import { useMemo } from "react";
import { useI18n } from "../../../i18n";
import {
  type BinaryBlueprintGrid,
  buildBinaryBlueprintGrid,
  buildFourNCardBlueprintGrid,
  buildLimiter245BlueprintGrid,
  buildThirdSplitBlueprintGrid,
} from "../../../utils/uniformBinaryBlueprint";
import type { UniformBinaryPlan } from "../../../utils/uniformBinaryPower";
import BlueprintCell from "../SolutionDiagram/BlueprintCell";

export interface BinaryBlueprintDiagramProps {
  plan: UniformBinaryPlan;
}

interface LabelItem {
  startCol: number;
  length: number;
  text: string;
}

function LabelRow({
  items,
  style,
}: {
  items: LabelItem[];
  style: React.CSSProperties;
}) {
  if (items.length === 0) return null;
  return (
    <div
      className="grid gap-0 text-[11px] font-semibold text-endfield-text/70"
      style={style}
    >
      {items.map((item) => (
        <span
          key={`${item.startCol}-${item.text}`}
          style={{
            gridColumn: `${item.startCol + 1} / span ${item.length}`,
            gridRow: 1,
          }}
          className="text-center font-mono leading-5 text-endfield-yellow whitespace-nowrap"
        >
          {item.text}
        </span>
      ))}
    </div>
  );
}

function BlueprintGrid({
  grid,
  fuelId,
  topLabels = [],
  bottomLabels = [],
}: {
  grid: BinaryBlueprintGrid;
  fuelId: string;
  topLabels?: LabelItem[];
  bottomLabels?: LabelItem[];
}) {
  const { t } = useI18n();
  const gridStyle = {
    gridTemplateColumns: `repeat(${grid.columns}, minmax(2.5rem, 1fr))`,
  };

  return (
    <div className="overflow-x-auto pb-1">
      <div className="w-max mx-auto">
        <LabelRow items={topLabels} style={gridStyle} />
        <section
          className="blueprint-grid inline-block border border-endfield-gray-light p-2 w-max"
          aria-label={t("blueprintPreview")}
        >
          <div className="grid gap-0" style={gridStyle}>
            {grid.cells.flatMap((row, rowIndex) =>
              row.map((cell, colIndex) => (
                <div
                  key={`${rowIndex}-${colIndex}-${String(cell?.partId ?? "empty")}-${String(cell?.face ?? "")}`}
                  style={{
                    gridRow: rowIndex + 1,
                    gridColumn: colIndex + 1,
                  }}
                >
                  <BlueprintCell
                    part={cell}
                    rowIndex={rowIndex}
                    colIndex={colIndex}
                  />
                </div>
              )),
            )}
            {grid.overlays.map((overlay, index) => {
              const isPool = overlay.kind === "thermal_pool";
              return (
                <div
                  key={`overlay-${index}-${overlay.kind}-${overlay.row}-${overlay.col}`}
                  style={{
                    gridRow: `${overlay.row + 1} / span ${overlay.rowSpan}`,
                    gridColumn: `${overlay.col + 1} / span ${overlay.colSpan}`,
                  }}
                  className={
                    isPool
                      ? "relative z-10 flex flex-col items-center justify-center gap-0.5 border border-endfield-yellow/60 bg-endfield-yellow/10 p-1 text-[10px] text-endfield-yellow"
                      : "relative z-10 flex flex-col items-center justify-center gap-1 border border-endfield-gray-light bg-endfield-gray p-1 text-[10px] text-endfield-text-light"
                  }
                >
                  {isPool ? (
                    <>
                      <span className="text-lg font-bold leading-none">T</span>
                      <span className="leading-tight">{t("binaryPools")}</span>
                    </>
                  ) : (
                    <>
                      <img
                        src={`/fuels/${fuelId}.webp`}
                        alt=""
                        className="h-8 w-8 object-contain"
                        draggable={false}
                      />
                      <span className="leading-tight">
                        {t("binaryBlueprintStorageBox")}
                      </span>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </section>
        <LabelRow items={bottomLabels} style={gridStyle} />
      </div>
    </div>
  );
}

export default function BinaryBlueprintDiagram({
  plan,
}: BinaryBlueprintDiagramProps) {
  const { t } = useI18n();
  const binaryGrid = useMemo(() => buildBinaryBlueprintGrid(plan), [plan]);
  const limiterGrid = useMemo(() => buildLimiter245BlueprintGrid(), []);
  const thirdSplitGrid = useMemo(() => buildThirdSplitBlueprintGrid(), []);
  const fourNCardGrid = useMemo(() => buildFourNCardBlueprintGrid(), []);

  const outputStartCol = binaryGrid.columns - 3;
  const topLabels: LabelItem[] = [
    ...binaryGrid.groups
      .filter((group) => group.labelSide === "top")
      .map((group) => ({
        startCol: group.startCol,
        length: group.length,
        text: group.label,
      })),
    { startCol: outputStartCol, length: 3, text: t("binaryBlueprintOutput") },
  ];
  const bottomLabels: LabelItem[] = [
    {
      startCol: 0,
      length: 3,
      text: t("binaryBlueprintBinaryInput"),
    },
    ...binaryGrid.groups
      .filter((group) => group.labelSide === "bottom")
      .map((group) => ({
        startCol: group.startCol,
        length: group.length,
        text: group.label,
      })),
    { startCol: outputStartCol, length: 3, text: t("binaryBlueprintWaste") },
  ];

  return (
    <div className="notranslate" translate="no">
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-endfield-text/60">
        <span>{t("binaryDiagramBitOrder")}</span>
        <span>
          {t("binaryBitsLsb")}: {plan.lsbBits}
        </span>
        {plan.omittedLowZeros > 0 ? (
          <span>
            {t("binaryOmittedZeros", { count: plan.omittedLowZeros })}:{" "}
            {plan.effectiveLsbBits}
          </span>
        ) : null}
      </div>

      <div className="space-y-4">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-[11px] font-bold text-endfield-text-light uppercase tracking-widest">
              {`24/25 ${t("binaryLimiter")}`}
            </span>
            <span className="text-[11px] font-semibold text-red-400">
              {t("binaryBlueprintStorageBoxNote")}
            </span>
          </div>
          <BlueprintGrid grid={limiterGrid} fuelId={plan.fuelId} />
        </div>
        <div className="flex items-center gap-2 text-[11px] text-endfield-text/70">
          <span className="h-px flex-1 bg-endfield-gray-light/40" />
          <span>{t("binaryBlueprintConnector")}</span>
          <span className="h-px flex-1 bg-endfield-gray-light/40" />
        </div>
        <div>
          <div className="mb-1 text-[11px] font-bold text-endfield-text-light uppercase tracking-widest">
            {t("binaryDiagramBinary")}
          </div>
          <BlueprintGrid
            grid={binaryGrid}
            fuelId={plan.fuelId}
            topLabels={topLabels}
            bottomLabels={bottomLabels}
          />
        </div>
        <div>
          <div className="mb-1 text-[11px] font-bold text-endfield-text-light uppercase tracking-widest">
            {t("binaryAuxThirdTitle")}
          </div>
          <BlueprintGrid grid={thirdSplitGrid} fuelId={plan.fuelId} />
          <p className="mt-1 text-[11px] text-endfield-text/60 leading-relaxed">
            {t("binaryAuxThirdNote")}
          </p>
        </div>
        <div>
          <div className="mb-1 text-[11px] font-bold text-endfield-text-light uppercase tracking-widest">
            {t("binaryAuxFourNTitle")}
          </div>
          <BlueprintGrid grid={fourNCardGrid} fuelId={plan.fuelId} />
          <p className="mt-1 text-[11px] text-endfield-text/60 leading-relaxed">
            {t("binaryAuxFourNNote")}
          </p>
        </div>
        <div>
          <div className="mb-1 text-[11px] font-bold text-endfield-text-light uppercase tracking-widest">
            {t("binaryAuxHalfTitle")}
          </div>
          <p className="text-[11px] text-endfield-text/60 leading-relaxed">
            {t("binaryAuxHalfNote")}
          </p>
        </div>
      </div>

      <p className="mt-2 text-[11px] text-endfield-text/60 leading-relaxed">
        {t("binaryDiagramBlueprintNote")}
      </p>
    </div>
  );
}
