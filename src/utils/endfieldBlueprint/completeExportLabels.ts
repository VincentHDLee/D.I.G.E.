/**
 * 完整导出图的文案与信息区（一句话定位：把 28 条文案的兜底取值，以及「参数 / 摘要」
 * 两列的 label-value 组装，从绘制代码里分出来）。
 *
 * 为什么单独拆：这两段是纯数据整理，不碰 canvas；原来夹在 685 行的绘制文件头部，
 * 改一条文案要翻过整张图的布局代码。文案缺省值一律回落到英文。
 */

import { toFiniteOrNull } from "./blueprintCore";
import { formatExportValue } from "./drawUtils";

/** 文案表：字符串项与三张名称表混在一个对象里 */
export interface CompleteExportLabels {
  [key: string]: string | Record<string, string> | null;
}

/** 把调用方传入的松散文案对象补成完整的文案表 */
export function getCompleteExportLabels(
  labels: Record<string, unknown> = {},
): CompleteExportLabels {
  return {
    title: (labels.title as string) || "D.I.G.E. Complete Export",
    exportTime: (labels.exportTime as string) || "Export Time",
    parameters: (labels.parameters as string) || "Parameters",
    summary: (labels.summary as string) || "Summary",
    branches: (labels.branches as string) || "Branches",
    chart: (labels.chart as string) || "Precise Chart",
    targetPower: (labels.targetPower as string) || "Target Power",
    minBatteryPercent:
      (labels.minBatteryPercent as string) || "Min Battery (%)",
    maxWaste: (labels.maxWaste as string) || "Max Waste",
    maxBranches: (labels.maxBranches as string) || "Max Branches",
    branchPhaseOffset:
      (labels.branchPhaseOffset as string) || "Branch Phase Offset (cells)",
    excludeBelt: (labels.excludeBelt as string) || "Exclude Belts",
    primaryFuel: (labels.primaryFuel as string) || "Primary Fuel",
    secondaryFuel: (labels.secondaryFuel as string) || "Secondary Fuel",
    inputSource: (labels.inputSource as string) || "Input Source",
    actualPower: (labels.actualPower as string) || "Actual Power",
    cyclePeriod: (labels.cyclePeriod as string) || "Cycle Period",
    variance: (labels.variance as string) || "Variance",
    minBattery: (labels.minBattery as string) || "Min Battery",
    branchCount: (labels.branchCount as string) || "Branches",
    totalSplitters: (labels.totalSplitters as string) || "Total Splitters",
    stateOn: (labels.stateOn as string) || "On",
    stateOff: (labels.stateOff as string) || "Off",
    excludeBeltOn: (labels.excludeBeltOn as string) || "Enabled",
    excludeBeltOff: (labels.excludeBeltOff as string) || "Disabled",
    branch: (labels.branch as string) || "Branch",
    footnote: (labels.footnote as string) || "",
    primaryFuelNameMap:
      labels.primaryFuelNameMap && typeof labels.primaryFuelNameMap === "object"
        ? (labels.primaryFuelNameMap as Record<string, string>)
        : null,
    secondaryFuelNameMap:
      labels.secondaryFuelNameMap &&
      typeof labels.secondaryFuelNameMap === "object"
        ? (labels.secondaryFuelNameMap as Record<string, string>)
        : null,
    inputSourceNameMap:
      labels.inputSourceNameMap && typeof labels.inputSourceNameMap === "object"
        ? (labels.inputSourceNameMap as Record<string, string>)
        : null,
  };
}

/**
 * 组装信息区两列：左列参数、右列摘要。
 * 燃料与输入源优先查名称表，查不到再退回原始值。
 */
export function buildCompleteInfoSections(
  payload: Record<string, unknown>,
  labels: CompleteExportLabels,
): {
  parameters: { label: string; value: string }[];
  summary: { label: string; value: string }[];
} {
  const params = (payload?.params || {}) as Record<string, unknown>;
  const summary = (payload?.solutionSummary || {}) as Record<string, unknown>;
  const branches = Array.isArray(payload?.branches)
    ? (payload.branches as Record<string, unknown>[])
    : [];
  const resolveMappedValue = (
    value: unknown,
    nameMap: Record<string, string> | null,
  ): string => {
    if (value == null) return "-";
    const key = String(value);
    const mappedValue =
      nameMap && Object.hasOwn(nameMap, key) ? nameMap[key] : "";
    if (typeof mappedValue === "string" && mappedValue.trim()) {
      return mappedValue.trim();
    }
    return formatExportValue(value);
  };
  const excludeBeltValue =
    typeof params.excludeBelt === "boolean"
      ? params.excludeBelt
        ? String(labels.excludeBeltOn ?? "")
        : String(labels.excludeBeltOff ?? "")
      : formatExportValue(params.excludeBelt);
  const branchPhaseOffsetValues =
    branches.length > 0
      ? branches
          .map((branch, index) => {
            const rawOffset = toFiniteOrNull(branch?.phaseOffsetCells);
            const offset =
              rawOffset == null ? 0 : Math.max(0, Math.round(rawOffset));
            return `${String(labels.branch ?? "")} ${index + 1}: ${offset}`;
          })
          .join(" | ")
      : "-";

  return {
    parameters: [
      {
        label: String(labels.targetPower ?? ""),
        value: `${formatExportValue(payload?.targetPower)}w`,
      },
      {
        label: String(labels.minBatteryPercent ?? ""),
        value: `${formatExportValue(params.minBatteryPercent)}%`,
      },
      {
        label: String(labels.maxWaste ?? ""),
        value: formatExportValue(params.maxWaste),
      },
      {
        label: String(labels.maxBranches ?? ""),
        value: formatExportValue(params.maxBranches),
      },
      {
        label: String(labels.branchPhaseOffset ?? ""),
        value: branchPhaseOffsetValues,
      },
      { label: String(labels.excludeBelt ?? ""), value: excludeBeltValue },
      {
        label: String(labels.primaryFuel),
        value: resolveMappedValue(
          params.primaryFuelId,
          labels.primaryFuelNameMap as Record<string, string> | null,
        ),
      },
      {
        label: String(labels.secondaryFuel),
        value: resolveMappedValue(
          params.secondaryFuelId,
          labels.secondaryFuelNameMap as Record<string, string> | null,
        ),
      },
      {
        label: String(labels.inputSource),
        value: resolveMappedValue(
          params.inputSourceId,
          labels.inputSourceNameMap as Record<string, string> | null,
        ),
      },
    ],
    summary: [
      {
        label: String(labels.actualPower ?? ""),
        value: `${formatExportValue(summary.avgPower)}w`,
      },
      {
        label: String(labels.cyclePeriod ?? ""),
        value: `${formatExportValue(summary.period)}s`,
      },
      {
        label: String(labels.variance ?? ""),
        value: formatExportValue(summary.variance),
      },
      {
        label: String(labels.minBattery ?? ""),
        value: `${formatExportValue(summary.minBattery)} (${formatExportValue(summary.minBatteryPercent)}%)`,
      },
      {
        label: String(labels.branchCount ?? ""),
        value: formatExportValue(summary.branchCount),
      },
      {
        label: String(labels.totalSplitters ?? ""),
        value: formatExportValue(summary.totalSplitters),
      },
    ],
  };
}
