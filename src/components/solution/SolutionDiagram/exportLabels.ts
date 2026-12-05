/**
 * 完整导出图的文案包（一句话定位：把「完整图要用到的 50 条文案 + 三张名称表」从组件里
 * 收成一次纯函数调用）。
 *
 * 为什么单独拆：原来这些字面量直接写在导出回调里，一个回调 90 行里 70 行是文案，
 * 既看不出导出真正做了什么，也没法核对新增文案是否漏了某个语言。
 */

import {
  FUEL_OPTIONS,
  INPUT_SOURCE_OPTIONS,
  SECONDARY_FUEL_OPTIONS,
} from "../../../utils/constants";
import type { DiagramTranslate } from "./diagramTypes";

/** 导出图的文案包：`chartLabels` 贴图例，`completeLabels` 贴信息区与名称表 */
export interface CompleteExportLabelBundle {
  chartLabels: Record<string, string>;
  completeLabels: Record<string, unknown>;
}

/** 名称表缺名时的占位，保持与原实现一致 */
const MISSING_NAME = "-";

/** 取某个选项在当前语言下的名字：locale → en → id → `-` */
function localizeOptionName(
  option: { name?: Record<string, string>; id?: string },
  locale: string,
): string {
  return (
    option?.name?.[locale] || option?.name?.en || option?.id || MISSING_NAME
  );
}

/** 构造完整导出图需要的全部文案与三种名称表 */
export function buildCompleteExportLabelBundle({
  t,
  locale,
}: {
  t: DiagramTranslate;
  locale: string;
}): CompleteExportLabelBundle {
  const primaryFuelNameMap = Object.fromEntries(
    FUEL_OPTIONS.map((option) => [
      option.id,
      localizeOptionName(option, locale),
    ]),
  );
  const secondaryFuelNameMap = Object.fromEntries(
    SECONDARY_FUEL_OPTIONS.map((option) => [
      option.id,
      localizeOptionName(option, locale),
    ]),
  );
  const inputSourceNameMap = Object.fromEntries(
    INPUT_SOURCE_OPTIONS.map((option) => [
      option.id,
      localizeOptionName(option, locale),
    ]),
  );

  return {
    chartLabels: {
      currentPower: t("currentPower"),
      targetPowerLine: t("targetPowerLine"),
      batteryLevel: t("batteryLevel"),
      minBatteryPercent: t("minBatteryPercent"),
      branch: t("branch"),
      burnStateShort: t("burnStateShort"),
      powerAxis: t("powerAxis"),
      batteryAxis: t("batteryAxis"),
      stateOn: t("stateOn"),
      stateOff: t("stateOff"),
    },
    completeLabels: {
      title: t("completeExportImageTitle"),
      exportTime: t("exportTime"),
      parameters: t("constraints"),
      summary: t("summary"),
      branches: t("solutionDiagram"),
      chart: t("cycleChart"),
      targetPower: t("targetPower"),
      minBatteryPercent: t("minBatteryPercent"),
      maxWaste: t("maxWaste"),
      maxBranches: t("maxBranches"),
      branchPhaseOffset: t("branchPhaseOffset"),
      excludeBelt: t("excludeBelt"),
      primaryFuel: t("primaryFuel"),
      secondaryFuel: t("secondaryFuel"),
      inputSource: t("inputSource"),
      actualPower: t("actualPower"),
      cyclePeriod: t("cyclePeriod"),
      variance: t("variance"),
      minBattery: t("minBatteryShort"),
      branchCount: t("branchesShort"),
      totalSplitters: t("legendBlueprintS"),
      branch: t("branch"),
      stateOn: t("stateOn"),
      stateOff: t("stateOff"),
      excludeBeltOn: t("enabled"),
      excludeBeltOff: t("disabled"),
      footnote: t("completeExportFootnote"),
      primaryFuelNameMap,
      secondaryFuelNameMap,
      inputSourceNameMap,
    },
  };
}
