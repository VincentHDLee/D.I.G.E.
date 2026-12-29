/**
 * 二进制稳流方案流程图（一句话定位：**把「满带输入 → 24/25 限流 → 均匀二进制
 * → 1/3 分流 → 热能池」画成横向流程，并列出逐位串**）。
 *
 * 版式沿用 `SolutionDiagram/SimpleBranch` 的横向流程样式与配色；
 * 这里不画游戏蓝图，也不使用蓝图导出（那部分只认求解器的 oscillating 支路）。
 */

import { useI18n } from "../../../i18n";
import type { UniformBinaryPlan } from "../../../utils/uniformBinaryPower";
import Icon from "../../ui/Icon";

type FlowNodeTone = "input" | "highlight" | "normal" | "gen";

function FlowNode({
  label,
  detail,
  tone = "normal",
}: {
  label: string;
  detail?: string;
  tone?: FlowNodeTone;
}) {
  const toneClass =
    tone === "highlight"
      ? "border-endfield-yellow/60 bg-endfield-yellow/15 text-endfield-yellow"
      : tone === "gen"
        ? "border-endfield-yellow/50 bg-endfield-yellow/10 text-endfield-yellow"
        : tone === "input"
          ? "border-endfield-text-light/40 bg-endfield-gray text-endfield-text-light"
          : "border-endfield-gray-light bg-endfield-gray text-endfield-text-light";
  return (
    <div
      className={`shrink-0 min-h-12 px-2.5 py-1.5 border flex flex-col justify-center ${toneClass}`}
    >
      <span className="text-[11px] font-bold leading-tight whitespace-nowrap">
        {label}
      </span>
      {detail ? (
        <span className="text-[10px] leading-tight opacity-80 whitespace-nowrap">
          {detail}
        </span>
      ) : null}
    </div>
  );
}

export interface BinaryFlowDiagramProps {
  plan: UniformBinaryPlan;
  fuelName: string;
  fuelPower: number;
  inputSpeed: number;
}

export default function BinaryFlowDiagram({
  plan,
  fuelName,
  fuelPower,
  inputSpeed,
}: BinaryFlowDiagramProps) {
  const { t } = useI18n();

  return (
    <div className="notranslate" translate="no">
      <div className="overflow-x-auto">
        <div className="inline-flex items-center gap-1.5 w-max py-1">
          <FlowNode
            tone="input"
            label={t("binaryDiagramInput")}
            detail={`${fuelName} · ${t("binaryDiagramInputRate", { speed: inputSpeed })}`}
          />
          <Icon
            name="arrow_right_alt"
            className="text-endfield-text/50 shrink-0"
          />
          <div className="flex flex-col items-start">
            <FlowNode
              tone="highlight"
              label={t("binaryLimiter")}
              detail="24/25"
            />
            <span className="mt-0.5 max-w-44 text-[10px] font-semibold leading-tight text-red-400">
              {t("binaryBlueprintStorageBoxNote")}
            </span>
          </div>
          <Icon
            name="arrow_right_alt"
            className="text-endfield-text/50 shrink-0"
          />
          <FlowNode
            label={t("binaryDiagramBinary")}
            detail={`k = ${plan.bits}`}
          />
          <Icon
            name="arrow_right_alt"
            className="text-endfield-text/50 shrink-0"
          />
          <FlowNode label={t("binarySplitter")} detail="1/3" />
          <Icon
            name="arrow_right_alt"
            className="text-endfield-text/50 shrink-0"
          />
          <FlowNode
            tone="gen"
            label={t("binaryDiagramPools", { count: plan.poolCount })}
            detail={`${plan.poolCount} × ${fuelPower} W`}
          />
        </div>
      </div>

      <div className="mt-3">
        <div className="mb-1 text-[11px] text-endfield-text/60">
          {t("binaryDiagramBitOrder")}
        </div>
        <div className="inline-flex items-center gap-1 w-max overflow-x-auto max-w-full pb-1">
          {plan.lsbBits.split("").map((bit, index) => (
            <span
              key={`${index}-${bit}`}
              className={`w-6 h-6 shrink-0 border flex items-center justify-center font-mono text-[11px] ${
                bit === "1"
                  ? "border-endfield-yellow/60 bg-endfield-yellow/10 text-endfield-yellow"
                  : "border-endfield-gray-light text-endfield-text/50"
              }`}
            >
              {bit}
            </span>
          ))}
        </div>
        {plan.omittedLowZeros > 0 ? (
          <div className="mt-1 text-[11px] text-endfield-text/60">
            {t("binaryOmittedZeros", { count: plan.omittedLowZeros })}:{" "}
            <code className="font-mono text-endfield-text-light">
              {plan.effectiveLsbBits}
            </code>
          </div>
        ) : null}
      </div>

      <div className="mt-3 text-[11px] text-endfield-text/60">
        {t("binaryDiagramCore", { base: plan.basePower })}
      </div>
    </div>
  );
}
