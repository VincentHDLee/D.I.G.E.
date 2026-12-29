/**
 * 二进制稳流发电页面（一句话定位：**顶栏「二进制稳流」模式的主区内容，
 * 把均匀二进制构造的公式、位串、安全下限与流程图一次展示**）。
 *
 * 只读目标功率 + 主燃料 + 输入源；不触碰求解器、不产生 worker 任务。
 * 不是官方蓝图：这里只给参数和流程示意。
 */

import { useMemo, useState } from "react";
import { useI18n } from "../../../i18n";
import type { CalcParams } from "../../../types/calc";
import {
  CONSTANTS,
  INPUT_SOURCES,
  resolveFuel,
  SECONDARY_FUEL_OPTIONS,
} from "../../../utils/constants";
import {
  evaluateUniformBinary,
  type UniformBinaryResult,
} from "../../../utils/uniformBinaryPower";
import CollapsibleSection from "../../ui/CollapsibleSection";
import Icon from "../../ui/Icon";
import BinaryBlueprintDiagram from "./BinaryBlueprintDiagram";
import BinaryFlowDiagram from "./BinaryFlowDiagram";

export interface BinaryStabilizerProps {
  params: CalcParams;
}

const VIEW_BUTTON =
  "inline-flex h-7 shrink-0 items-center border px-2 text-xs select-none transition-colors";
const VIEW_BUTTON_ACTIVE =
  "border-endfield-yellow text-endfield-yellow bg-endfield-yellow/10";
const VIEW_BUTTON_INACTIVE =
  "border-endfield-gray-light text-endfield-text/70 hover:border-endfield-yellow/60";

function reserveRange(bestSwingJ: number, worstSwingJ: number) {
  const remaining = (swing: number) =>
    (CONSTANTS.BATTERY_CAPACITY - swing) / 1000;
  return bestSwingJ === worstSwingJ
    ? String(remaining(worstSwingJ))
    : `${remaining(worstSwingJ)} – ${remaining(bestSwingJ)}`;
}

function Metric({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] text-endfield-text/60">{label}</div>
      <div className="text-sm font-bold text-endfield-text-light break-words">
        {children}
      </div>
    </div>
  );
}

function UnavailableMessage({ result }: { result: UniformBinaryResult }) {
  const { t } = useI18n();
  if (result.status !== "unavailable") return null;

  let message: string;
  switch (result.reason) {
    case "unsupported-fuel":
      message = t("binaryErrFuel");
      break;
    case "unsupported-input-source":
      message = t("binaryErrInput");
      break;
    case "invalid-target":
      message = t("binaryErrInvalid");
      break;
    case "below-core-power":
      message = t("binaryErrBelowCore", { base: result.basePower });
      break;
    case "no-residual":
      message = t("binaryErrNoResidual", { base: result.basePower });
      break;
    case "not-five-step":
      message = t("binaryErrStep", {
        targets: result.nearestTargets?.join(" / ") ?? "—",
      });
      break;
    case "not-constructible":
      message = t("binaryErrConstructible", {
        step: result.targetStep ?? 5,
        targets: result.nearestTargets?.join(" / ") ?? "—",
      });
      break;
    case "out-of-range":
      if (result.bits == null || result.maxTargetPower == null) {
        message = t("binaryErrInvalid");
        break;
      }
      message = t("binaryErrRange", {
        bits: result.bits,
        max: result.maxTargetPower,
      });
      break;
    default:
      message = t("binaryErrInvalid");
  }

  return (
    <output className="block border-l-2 border-endfield-yellow bg-endfield-yellow/10 px-3 py-3 sm:px-4 sm:py-4">
      <p className="text-sm text-endfield-yellow leading-relaxed">{message}</p>
    </output>
  );
}

export default function BinaryStabilizer({ params }: BinaryStabilizerProps) {
  const { t, locale } = useI18n();
  const [diagramCollapsed, setDiagramCollapsed] = useState(false);
  const [diagramView, setDiagramView] = useState<"simple" | "blueprint">(
    "simple",
  );
  const fuel = resolveFuel(params.primaryFuelId, params.fuelOverrides);
  const fuelName =
    fuel?.name?.[locale] ||
    fuel?.name?.en ||
    SECONDARY_FUEL_OPTIONS.find((item) => item.id === params.primaryFuelId)
      ?.name?.[locale] ||
    params.primaryFuelId;

  const inputSourceId = params.inputSourceId ?? "warehouse";
  const inputSpeed =
    INPUT_SOURCES[inputSourceId]?.speed ?? CONSTANTS.BELT_SPEED;
  const fuelPower = fuel?.power ?? 0;

  const result = useMemo(
    () =>
      evaluateUniformBinary({
        targetPower: params.targetPower,
        fuelId: params.primaryFuelId,
        inputSourceId: params.inputSourceId,
        fuelOverrides: params.fuelOverrides,
      }),
    [
      params.targetPower,
      params.primaryFuelId,
      params.inputSourceId,
      params.fuelOverrides,
    ],
  );

  return (
    <div
      className="flex-1 flex flex-col overflow-hidden notranslate [zoom:1.25]"
      translate="no"
    >
      <div className="flex-1 overflow-auto scrollbar-gutter-stable p-2 sm:p-4 space-y-3 sm:space-y-4">
        <section className="border border-endfield-gray-light bg-endfield-dark/60 p-3 sm:p-4 space-y-2">
          <div className="flex items-center gap-2">
            <Icon name="electric_bolt" className="text-endfield-yellow" />
            <h2 className="text-sm font-bold text-endfield-text uppercase tracking-widest">
              {t("binaryStabilizerTitle")}
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-endfield-text-light leading-relaxed">
            {t("binaryStabilizerIntro")}
          </p>
          <p className="text-[11px] text-endfield-text/60">
            {t("binaryLiveHint")}
          </p>
          <p className="text-[11px] text-endfield-text/60">
            {t("binarySourceNote")}
          </p>
        </section>

        <UnavailableMessage result={result} />

        {result.status === "ok" ? (
          <>
            <section className="border border-endfield-gray-light bg-endfield-gray/30 p-3 sm:p-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Metric label={t("targetPower")}>{result.targetPower} W</Metric>
                <Metric label={t("binaryAveragePower")}>
                  <span className="text-endfield-yellow">
                    {result.averagePower} W
                  </span>{" "}
                  <span className="text-[11px] font-normal text-endfield-yellow/80">
                    {t("binaryExactMatch")}
                  </span>
                </Metric>
                <Metric label={t("primaryFuel")}>{fuelName}</Metric>
                <Metric label={t("binaryBasePower")}>
                  {result.basePower} W
                </Metric>
                <Metric label={t("binaryFullBelt")}>
                  {result.fullBeltPower} W
                </Metric>
                <Metric label={t("binaryBits")}>{result.bits}</Metric>
                <Metric label={t("binaryX")}>{result.x}</Metric>
                <Metric label={t("binaryPools")}>
                  {t("binaryPoolsValue", { count: result.poolCount })}
                </Metric>
              </div>

              <div className="mt-4 border-t border-endfield-gray-light/70 pt-3 space-y-1 text-[11px] sm:text-xs text-endfield-text/70">
                <div>
                  <code className="font-mono text-endfield-text-light">
                    {result.basePower} + {result.targetStep} ×{" "}
                    {result.targetStepIndex} = {result.averagePower} W
                  </code>
                </div>
                <div>
                  <code className="font-mono text-endfield-text-light">
                    {result.fullBeltPower} × 24/25 × {result.x}/2^{result.bits}{" "}
                    × 1/3 = {result.netPower} W
                  </code>
                </div>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Metric label={t("binaryNet")}>
                  {result.netPower} W
                  <span className="block text-xs font-normal text-endfield-text/70">
                    {t("binaryCycles", {
                      period: result.cycle.periodSeconds,
                      cells: result.cycle.cellsPerPeriod,
                    })}
                  </span>
                </Metric>
                <Metric label={t("binarySteadyRange")}>
                  {reserveRange(
                    result.cycle.bestSwingJ,
                    result.cycle.worstSwingJ,
                  )}{" "}
                  kJ
                </Metric>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-endfield-text/60">
                    {t("binaryBitsLsb")}
                  </div>
                  <code className="block mt-0.5 font-mono text-sm text-endfield-text-light break-all">
                    {result.lsbBits}
                  </code>
                  {result.omittedLowZeros > 0 ? (
                    <div className="mt-1 text-[11px] text-endfield-text/60">
                      {t("binaryOmittedZeros", {
                        count: result.omittedLowZeros,
                      })}
                      :{" "}
                      <code className="font-mono text-endfield-text-light">
                        {result.effectiveLsbBits}
                      </code>
                    </div>
                  ) : null}
                </div>
                <div className="grid gap-2 text-xs">
                  <div>
                    <span className="text-endfield-text/60">
                      {t("binaryLimiter")}：
                    </span>
                    <span className="text-endfield-text-light">
                      {t("binaryLimiterValue")}
                    </span>
                  </div>
                  <div>
                    <span className="text-endfield-text/60">
                      {t("binarySplitter")}：
                    </span>
                    <span className="text-endfield-text-light">
                      {t("binarySplitterValue")}
                    </span>
                  </div>
                </div>
              </div>

              <p className="mt-3 text-[11px] text-endfield-text/60 leading-relaxed">
                {t("binaryPoolHint")}
              </p>
            </section>

            {result.belowBatteryReserve ? (
              <section
                role="alert"
                className={`border-l-2 px-3 py-3 text-sm sm:px-4 sm:py-4 ${result.cycle.worstSwingJ >= CONSTANTS.BATTERY_CAPACITY ? "border-red-400 bg-red-400/10 text-red-400" : "border-endfield-yellow bg-endfield-yellow/10 text-endfield-yellow"}`}
              >
                {result.cycle.worstSwingJ >= CONSTANTS.BATTERY_CAPACITY
                  ? t("binaryDry")
                  : t("binaryLowReserve")}
              </section>
            ) : null}

            {result.belowMinSafePower && (
              <p className="text-xs text-endfield-text/80">
                {t("binaryBelowMinSafe", { min: result.minSafePower })}
              </p>
            )}

            <section className="border border-endfield-gray-light bg-endfield-gray/30 p-3 sm:p-4">
              <CollapsibleSection
                title={t("solutionDiagram")}
                collapsed={diagramCollapsed}
                onToggle={() => setDiagramCollapsed((value) => !value)}
                icon="account_tree"
                expandLabel={t("expandSection")}
                collapseLabel={t("collapseSection")}
              >
                <fieldset className="mb-3 inline-flex gap-1 border-0 p-0">
                  <legend className="sr-only">
                    {t("binaryDiagramViewLabel")}
                  </legend>
                  <button
                    type="button"
                    aria-pressed={diagramView === "simple"}
                    onClick={() => setDiagramView("simple")}
                    className={`${VIEW_BUTTON} ${
                      diagramView === "simple"
                        ? VIEW_BUTTON_ACTIVE
                        : VIEW_BUTTON_INACTIVE
                    }`}
                  >
                    {t("binaryDiagramSimple")}
                  </button>
                  <button
                    type="button"
                    aria-pressed={diagramView === "blueprint"}
                    onClick={() => setDiagramView("blueprint")}
                    className={`${VIEW_BUTTON} ${
                      diagramView === "blueprint"
                        ? VIEW_BUTTON_ACTIVE
                        : VIEW_BUTTON_INACTIVE
                    }`}
                  >
                    {t("binaryDiagramBlueprint")}
                  </button>
                </fieldset>
                {diagramView === "blueprint" ? (
                  <BinaryBlueprintDiagram plan={result} />
                ) : (
                  <BinaryFlowDiagram
                    plan={result}
                    fuelName={fuelName}
                    fuelPower={fuelPower}
                    inputSpeed={inputSpeed}
                  />
                )}
              </CollapsibleSection>
            </section>

            <section className="text-[11px] text-endfield-text/60 space-y-1">
              {result.sourceMinPower != null ? (
                <div>
                  {t("binarySourceMin")}：{result.sourceMinPower} W
                </div>
              ) : null}
              <div>
                {t("binaryProjectMin")}：{result.projectMinPower} W
              </div>
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
