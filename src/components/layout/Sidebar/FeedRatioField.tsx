import { useEffect, useMemo, useState } from "react";
import { useI18n } from "../../../i18n";
import type { CalcParams } from "../../../types/calc";
import type { Fuel } from "../../../utils/constants";
import { FUEL_OPTIONS_DISPLAY } from "../../../utils/constants";
import type { FallbackId } from "../../../utils/feedRatio/fallback";
import { suggestFallbacks } from "../../../utils/feedRatio/fallback";
import { solveSeparateFeed } from "../../../utils/feedRatio/ratioSearch";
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
 * 状态全部留在组件内：**不写入存档、不进入分享链接**，
 * 因此不会影响既有协议与旧存档。地区与准入口开关从 `params` 实时读取，
 * 与求解层做双重校验。
 */

const TOLERANCE_PRESETS = [0, 5, 10, 20] as const;
const MAX_PARTS = 4;
const DEFAULT_PARTS: Array<{ fuelId: string; share: number }> = [
  { fuelId: "wulingHigh", share: 1 },
  { fuelId: "wulingMid", share: 1 },
];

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
  onChange: (key: keyof CalcParams | string, value: unknown) => void;
  locale: string;
}

export default function FeedRatioField({
  params,
  onChange,
  locale,
}: FeedRatioFieldProps) {
  const { t } = useI18n();
  const [enabled, setEnabled] = useState(false);
  const [parts, setParts] = useState(DEFAULT_PARTS);
  const [tolerancePct, setTolerancePct] = useState(10);
  const [crossRegion, setCrossRegion] = useState(false);
  const [solution, setSolution] = useState<RatioSolution | null>(null);
  const [calculating, setCalculating] = useState(false);

  const fuelOptions = useMemo(
    () =>
      FUEL_OPTIONS_DISPLAY.map((fuel) => ({
        value: fuel.id,
        label: fuel.name?.[locale] || fuel.name?.en || fuel.id,
        image: fuel.image,
      })),
    [locale],
  );

  const region = params.factoryRegion === "valley" ? "valley" : "wuling";
  const gateExcluded = Boolean(params.excludeItemGateLimiter);
  const targetPowerW = Number(params.targetPower);

  // 防抖计算：约束较多时单次约 40ms，避免拖动目标功率时卡顿
  useEffect(() => {
    if (!enabled) {
      setSolution(null);
      setCalculating(false);
      return;
    }
    if (!(targetPowerW > 0)) {
      setSolution(null);
      setCalculating(false);
      return;
    }
    setCalculating(true);
    const timer = setTimeout(() => {
      setSolution(
        solveSeparateFeed({
          region,
          parts,
          targetPowerW,
          crossRegion,
          ratioTolerancePct: tolerancePct,
          excludeItemGateLimiter: gateExcluded,
        }),
      );
      setCalculating(false);
    }, 180);
    return () => clearTimeout(timer);
  }, [
    enabled,
    parts,
    tolerancePct,
    crossRegion,
    region,
    gateExcluded,
    targetPowerW,
  ]);

  const updatePart = (
    index: number,
    patch: Partial<(typeof parts)[number]>,
  ) => {
    setParts((current) =>
      current.map((part, i) => (i === index ? { ...part, ...patch } : part)),
    );
  };

  const addPart = () => {
    if (parts.length >= MAX_PARTS) return;
    const used = new Set(parts.map((p) => p.fuelId));
    const free = fuelOptions.find((option) => !used.has(option.value));
    if (!free) return;
    setParts([...parts, { fuelId: free.value, share: 1 }]);
  };

  const removePart = (index: number) => {
    if (parts.length <= 2) return;
    setParts(parts.filter((_, i) => i !== index));
  };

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

  const applyFallback = (id: FallbackId) => {
    if (id === "F-05") {
      const next = TOLERANCE_PRESETS.find((preset) => preset > tolerancePct);
      if (next !== undefined) setTolerancePct(next);
      return;
    }
    if (id === "F-04") {
      onChange("maxWaste", Math.max(Number(params.maxWaste) || 0, 2400));
      return;
    }
    if (id === "F-12") {
      setCrossRegion(true);
    }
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

  const renderPlan = (plan: FeedPlan) => (
    <li
      key={`${plan.powerW}-${plan.lanes.length}-${plan.kItemsPerMin}`}
      className={`px-2 py-1.5 border-l-2 space-y-1 ${
        plan.light === "red"
          ? "border-red-400 bg-red-400/10"
          : plan.light === "yellow"
            ? "border-amber-400 bg-amber-400/10"
            : "border-green-400/60 bg-green-400/5"
      }`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-bold text-endfield-text">
          {plan.powerW.toFixed(0)}w
        </span>
        <span className="text-[11px] text-endfield-text/70">
          {t("feedRatioWaste")} {plan.wasteW.toFixed(0)}w
        </span>
      </div>
      <div className="text-[11px] leading-4 text-endfield-text/70">
        {t("feedRatioRatio")} {formatRatio(plan)}
        {plan.ratioDeviationPct > 0.005
          ? ` (±${plan.ratioDeviationPct.toFixed(1)}%)`
          : ""}
        {" · "}
        {t("feedRatioOre")} {plan.oreCostPerMin.toFixed(0)}
      </div>
      <div className="text-[11px] leading-4 text-endfield-text/60">
        {plan.lanes
          .map(
            (lane) =>
              `${fuelLabel(lane.fuelId)} ${lane.ratePerMin.toFixed(2)}/min`,
          )
          .join(" · ")}
      </div>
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
    </li>
  );

  function fuelLabel(fuelId: string) {
    const fuel = FUEL_OPTIONS_DISPLAY.find((option) => option.id === fuelId) as
      | Fuel
      | undefined;
    return fuel?.name?.[locale] || fuel?.name?.en || fuelId;
  }

  function formatRatio(plan: FeedPlan) {
    const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
    const values = plan.actualRates.map((r) => Math.round(r.ratePerMin * 100));
    const divisor = values.reduce((acc, v) => gcd(acc, v), 0) || 1;
    return values.map((v) => v / divisor).join(":");
  }

  return (
    <div className="px-3 sm:px-4 py-3">
      <SidebarSection
        icon="percent"
        title={t("feedRatioTitle")}
        right={
          <button
            type="button"
            aria-pressed={enabled}
            onClick={() => setEnabled((v) => !v)}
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
                <div key={`${part.fuelId}-${index}`} className="flex gap-2">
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

            <div className="flex items-center gap-2">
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
                onClick={() => setCrossRegion((v) => !v)}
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
                  onClick={() => setTolerancePct(preset)}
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
