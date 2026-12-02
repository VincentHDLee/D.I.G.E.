import { useMemo } from "react";
import { useI18n } from "../../../i18n";
import type { CalcParams } from "../../../types/calc";
import type { Fuel } from "../../../utils/constants";
import { FUEL_OPTIONS_DISPLAY } from "../../../utils/constants";
import type { FallbackId } from "../../../utils/feedRatio/fallback";
import { suggestFallbacks } from "../../../utils/feedRatio/fallback";
import type {
  FeedPlan,
  RatioSolution,
  RatioWarning,
} from "../../../utils/feedRatio/types";
import Icon from "../../ui/Icon";
import Select from "../../ui/Select";
import SidebarSection from "./SidebarSection";

/**
 * 比例投料（A 路径）配置与结果。
 *
 * 状态由 `App` 持有（`RatioConfig`），本组件只负责呈现与回传——
 * 这样主「计算」按钮才能拿到同一份选择并生成图表 / 燃料消耗 / 方案流程图。
 *
 * 结果不写入存档、不进入分享链接。
 */

const TOLERANCE_PRESETS = [0, 5, 10, 20] as const;
const MAX_PARTS = 4;

export interface RatioConfig {
  enabled: boolean;
  parts: Array<{ fuelId: string; share: number }>;
  /** 互斥的主燃料：决定求解与图表默认展示的那一种 */
  primaryFuelId: string;
  tolerancePct: number;
  crossRegion: boolean;
}

export const DEFAULT_RATIO_CONFIG: RatioConfig = {
  enabled: false,
  parts: [
    { fuelId: "wulingHigh", share: 1 },
    { fuelId: "wulingMid", share: 1 },
  ],
  primaryFuelId: "wulingHigh",
  tolerancePct: 10,
  crossRegion: false,
};

const FAILURE_KEYS: Record<string, string> = {
  "ratio-invalid": "feedRatioFailureRatioInvalid",
  "ratio-window-empty": "feedRatioFailureRatioWindowEmpty",
  "supply-exhausted": "feedRatioFailureSupplyExhausted",
  "transfer-cap-exceeded": "feedRatioFailureTransferCapExceeded",
  "lane-below-floor": "feedRatioFailureLaneBelowFloor",
  "aggregate-ripple": "feedRatioFailureAggregateRipple",
  "pool-slot-exceeded": "feedRatioFailurePoolSlotExceeded",
  "phase-unverified": "feedRatioFailurePhaseUnverified",
};

export interface FeedRatioFieldProps {
  params: CalcParams;
  config: RatioConfig;
  solution: RatioSolution | null;
  calculating?: boolean;
  selectedPlanIndex: number;
  onConfigChange: (next: RatioConfig) => void;
  onSelectPlan: (index: number) => void;
  onChange: (key: keyof CalcParams | string, value: unknown) => void;
  locale: string;
}

export default function FeedRatioField({
  params,
  config,
  solution,
  calculating = false,
  selectedPlanIndex,
  onConfigChange,
  onSelectPlan,
  onChange,
  locale,
}: FeedRatioFieldProps) {
  const { t } = useI18n();

  const fuelOptions = useMemo(
    () =>
      FUEL_OPTIONS_DISPLAY.map((fuel) => ({
        value: fuel.id,
        label: fuel.name?.[locale] || fuel.name?.en || fuel.id,
        image: fuel.image,
      })),
    [locale],
  );

  const { enabled, parts, primaryFuelId, tolerancePct, crossRegion } = config;
  const plans = solution?.plans ?? [];
  const hasPhaseDependent = plans.some(
    (plan) => plan.evidence === "needs-phase-check",
  );

  const fallbacks = useMemo(() => {
    if (!solution) return [];
    return suggestFallbacks({
      failure: solution.failure,
      warnings: solution.warnings,
      hasPhaseDependentPlan: hasPhaseDependent,
    });
  }, [solution, hasPhaseDependent]);

  const patch = (next: Partial<RatioConfig>) =>
    onConfigChange({ ...config, ...next });

  const updatePart = (
    index: number,
    value: Partial<RatioConfig["parts"][number]>,
  ) => {
    patch({
      parts: parts.map((part, i) =>
        i === index ? { ...part, ...value } : part,
      ),
    });
  };

  const addPart = () => {
    if (parts.length >= MAX_PARTS) return;
    const used = new Set(parts.map((p) => p.fuelId));
    const free = fuelOptions.find((option) => !used.has(option.value));
    if (!free) return;
    patch({ parts: [...parts, { fuelId: free.value, share: 1 }] });
  };

  const removePart = (index: number) => {
    if (parts.length <= 2) return;
    const nextParts = parts.filter((_, i) => i !== index);
    const removed = parts[index]?.fuelId;
    patch({
      parts: nextParts,
      primaryFuelId:
        removed === primaryFuelId
          ? (nextParts[0]?.fuelId ?? primaryFuelId)
          : primaryFuelId,
    });
  };

  const applyFallback = (id: FallbackId) => {
    if (id === "F-05") {
      const next = TOLERANCE_PRESETS.find((preset) => preset > tolerancePct);
      if (next !== undefined) patch({ tolerancePct: next });
      return;
    }
    if (id === "F-04") {
      onChange("maxWaste", Math.max(Number(params.maxWaste) || 0, 2400));
      return;
    }
    if (id === "F-12") patch({ crossRegion: true });
  };

  const renderWarning = (warning: RatioWarning) => (
    <p
      key={`${warning.code}-${warning.fuelIds.join(",")}`}
      className="text-[11px] leading-4 text-endfield-yellow/90"
    >
      {warning.code === "gate-disabled-by-switch"
        ? t("feedRatioWarningGateSwitch")
        : t("feedRatioWarningGateRegion")}
    </p>
  );

  const fuelLabel = (fuelId: string) => {
    const fuel = FUEL_OPTIONS_DISPLAY.find((option) => option.id === fuelId) as
      | Fuel
      | undefined;
    return fuel?.name?.[locale] || fuel?.name?.en || fuelId;
  };

  const formatRatio = (plan: FeedPlan) => {
    const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
    const values = plan.actualRates.map((r) => Math.round(r.ratePerMin * 100));
    const divisor = values.reduce((acc, v) => gcd(acc, v), 0) || 1;
    return values.map((v) => v / divisor).join(":");
  };

  const renderPlan = (plan: FeedPlan, index: number) => {
    const active = index === selectedPlanIndex;
    return (
      <li key={`${plan.powerW}-${plan.lanes.length}-${plan.kItemsPerMin}`}>
        <button
          type="button"
          onClick={() => onSelectPlan(index)}
          aria-pressed={active}
          className={`w-full text-left px-2 py-1.5 border-l-2 space-y-1 transition-colors ${
            plan.light === "red"
              ? "border-red-400 bg-red-400/10"
              : plan.light === "yellow"
                ? "border-amber-400 bg-amber-400/10"
                : "border-green-400/60 bg-green-400/5"
          } ${active ? "ring-1 ring-endfield-yellow/70" : ""}`}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-bold text-endfield-text">
              {plan.powerW.toFixed(0)}w
            </span>
            <span className="text-[11px] text-endfield-text/70">
              {active ? t("feedRatioSelectedMark") : ""}
            </span>
          </div>
          <div className="text-[11px] leading-4 text-endfield-text/70">
            {t("feedRatioWaste")} {plan.wasteW.toFixed(0)}w ·{" "}
            {t("feedRatioRatio")} {formatRatio(plan)}
            {plan.ratioDeviationPct > 0.005
              ? `（±${plan.ratioDeviationPct.toFixed(1)}%）`
              : ""}{" "}
            · {t("feedRatioOre")} {plan.oreCostPerMin.toFixed(0)}
          </div>
          <div className="text-[11px] leading-4 text-endfield-text/60">
            {plan.lanes
              .map(
                (lane) =>
                  `${fuelLabel(lane.fuelId)} ${lane.ratePerMin.toFixed(2)}/min`,
              )
              .join(" · ")}
          </div>
          {!plan.poolExpressible && (
            <p className="text-[11px] leading-4 text-red-400/90">
              {t("feedRatioNeedsGate")}
            </p>
          )}
          {plan.evidence === "needs-phase-check" && (
            <p className="text-[11px] leading-4 text-endfield-yellow/80">
              {t("feedRatioEvidencePhase")}
            </p>
          )}
          {plan.light !== "green" && (
            <p className="text-[11px] leading-4 text-endfield-yellow/90">
              {plan.light === "red"
                ? t("feedRatioLightRed")
                : t("feedRatioLightYellow")}
            </p>
          )}
        </button>
      </li>
    );
  };

  return (
    <div className="px-3 sm:px-4 py-3">
      <SidebarSection
        icon="percent"
        title={t("feedRatioTitle")}
        right={
          <button
            type="button"
            aria-pressed={enabled}
            onClick={() => patch({ enabled: !enabled })}
            className={`h-6 px-2 text-[11px] border transition-colors ${
              enabled
                ? "border-endfield-yellow text-endfield-yellow bg-endfield-yellow/15"
                : "border-endfield-gray-light text-endfield-text/60"
            }`}
          >
            {enabled ? t("feedRatioEnableOn") : t("feedRatioEnableOff")}
          </button>
        }
      >
        <p className="text-[11px] leading-4 text-endfield-text/60">
          {t("feedRatioHint")}
        </p>

        {enabled && (
          <>
            <div className="space-y-2">
              {parts.map((part, index) => (
                <div
                  key={`${part.fuelId}-${index}`}
                  className="flex gap-2 items-center"
                >
                  <input
                    type="radio"
                    name="feed-ratio-primary"
                    checked={primaryFuelId === part.fuelId}
                    aria-label={t("feedRatioPrimaryFuel")}
                    title={t("feedRatioPrimaryFuel")}
                    onChange={() => patch({ primaryFuelId: part.fuelId })}
                    className="w-4 h-4 shrink-0 accent-endfield-yellow cursor-pointer"
                  />
                  <div className="flex-1 min-w-0">
                    <Select
                      id={`feed-ratio-fuel-${index}`}
                      value={part.fuelId}
                      options={fuelOptions}
                      onChange={(option) =>
                        updatePart(index, { fuelId: option.value })
                      }
                      ariaLabel={t("feedRatioFuel")}
                      renderOption={(option) => (
                        <>
                          {option.image ? (
                            <img
                              src={String(option.image)}
                              alt=""
                              className="w-5 h-5 object-contain"
                              aria-hidden="true"
                            />
                          ) : null}
                          <span>{option.label}</span>
                        </>
                      )}
                    />
                  </div>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={part.share}
                    aria-label={t("feedRatioShare")}
                    onChange={(event) =>
                      updatePart(index, {
                        share: Math.max(
                          1,
                          Math.round(Number(event.target.value) || 1),
                        ),
                      })
                    }
                    className="w-14 h-9 px-1 text-center text-sm bg-endfield-gray border border-endfield-gray-light text-endfield-text"
                  />
                  {parts.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removePart(index)}
                      aria-label={t("feedRatioRemoveFuel")}
                      className="w-8 h-9 flex items-center justify-center border border-endfield-gray-light text-endfield-text/60 hover:text-endfield-yellow"
                    >
                      <Icon name="close" className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {parts.length < MAX_PARTS && (
                <button
                  type="button"
                  onClick={addPart}
                  className="h-7 px-2 text-[11px] border border-endfield-gray-light text-endfield-text/70 hover:text-endfield-yellow"
                >
                  + {t("feedRatioAddFuel")}
                </button>
              )}
              <button
                type="button"
                aria-pressed={crossRegion}
                onClick={() => patch({ crossRegion: !crossRegion })}
                className={`h-7 px-2 text-[11px] border transition-colors ${
                  crossRegion
                    ? "border-amber-400 text-amber-400 bg-amber-400/10"
                    : "border-endfield-gray-light text-endfield-text/60"
                }`}
              >
                {t("feedRatioCrossRegion")}
              </button>
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-[11px] text-endfield-text/60 mr-1">
                {t("feedRatioTolerance")}
              </span>
              {TOLERANCE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={tolerancePct === preset}
                  onClick={() => patch({ tolerancePct: preset })}
                  className={`h-6 px-1.5 text-[11px] border transition-colors ${
                    tolerancePct === preset
                      ? "border-endfield-yellow text-endfield-yellow bg-endfield-yellow/15"
                      : "border-endfield-gray-light text-endfield-text/60"
                  }`}
                >
                  {preset === 0 ? t("feedRatioToleranceStrict") : `${preset}%`}
                </button>
              ))}
            </div>

            <div className="pt-1 space-y-2">
              {calculating && (
                <p className="text-[11px] text-endfield-text/60">
                  {t("feedRatioCalculating")}
                </p>
              )}

              {!calculating && solution?.warnings?.length
                ? solution.warnings.map(renderWarning)
                : null}

              {!calculating && plans.length > 0 && (
                <>
                  <p className="text-[11px] font-bold text-endfield-text/80">
                    {t("feedRatioResults", { count: plans.length })}
                  </p>
                  <ul className="space-y-1.5">
                    {plans.slice(0, 5).map(renderPlan)}
                  </ul>
                  <p className="text-[11px] leading-4 text-endfield-yellow/80">
                    {t("feedRatioApplyHint")}
                  </p>
                </>
              )}

              {!calculating && plans.length === 0 && solution?.failure && (
                <p className="text-[11px] leading-4 text-red-400">
                  {t(FAILURE_KEYS[solution.failure] ?? solution.failure)}
                </p>
              )}

              {!calculating && fallbacks.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-bold text-endfield-text/80">
                    {t("feedRatioFallbackTitle")}
                  </p>
                  <ul className="space-y-1">
                    {fallbacks.map((fallback) => (
                      <li key={fallback.id}>
                        <button
                          type="button"
                          onClick={() => applyFallback(fallback.id)}
                          className="w-full text-left text-[11px] leading-4 text-endfield-text/70 hover:text-endfield-yellow"
                        >
                          {t(fallback.messageKey)}
                          {fallback.changesIntent ? (
                            <span className="text-endfield-yellow/80">
                              {" "}
                              · {t("feedRatioChangesIntent")}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </>
        )}
      </SidebarSection>
    </div>
  );
}
