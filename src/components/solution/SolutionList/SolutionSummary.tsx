import { useI18n } from "../../../i18n";
import type { SolutionResult } from "../../../types/calc";
import { formatTime } from "../../../utils/constants";

export interface SolutionSummaryProps {
  solution: SolutionResult | undefined;
  /** 比例投料模式下的比例与消耗信息 */
  ratioInfo?: {
    ratioLabel: string;
    deviationPct: number;
    depletion: Array<{ fuelId: string; perMinute: number }>;
    oreCostPerMin: number;
    localOreBudget: number;
    importOrePerMin: number;
  } | null;
  /** 燃料显示名解析 */
  fuelLabelOf?: (fuelId: string) => string;
}

export default function SolutionSummary({
  solution,
  ratioInfo,
  fuelLabelOf,
}: SolutionSummaryProps) {
  const { t } = useI18n();

  if (!solution) return null;

  const phaseOffsetSummary =
    Array.isArray(solution.oscillating) && solution.oscillating.length > 0
      ? solution.oscillating
          .map(
            (branch, index) =>
              `#${index + 1}:${Math.max(0, Math.round(branch.phaseOffsetCells ?? 0))}`,
          )
          .join(", ")
      : null;

  return (
    <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 sm:gap-4 text-sm">
      {ratioInfo ? (
        <>
          <div className="flex items-center gap-1 sm:gap-2">
            <span className="text-endfield-text">{t("feedRatioRatio")}:</span>
            <span className="text-endfield-text-light font-bold">
              {ratioInfo.ratioLabel}
            </span>
            {ratioInfo.deviationPct > 0.005 ? (
              <span className="text-endfield-yellow">
                (±{ratioInfo.deviationPct.toFixed(1)}%)
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
            <span className="text-endfield-text">
              {t("feedRatioPerMinute")}:
            </span>
            <span className="text-endfield-text-light">
              {ratioInfo.depletion
                .map(
                  (item) =>
                    `${fuelLabelOf ? fuelLabelOf(item.fuelId) : item.fuelId} ${item.perMinute.toFixed(2)}`,
                )
                .join(" · ")}
            </span>
          </div>
        </>
      ) : null}
      <div className="flex items-center gap-1 sm:gap-2">
        <span className="text-endfield-text">{t("branchesShort")}:</span>
        <span className="text-endfield-text-light">{solution.branchCount}</span>
        <span className="text-endfield-text">
          {solution.isPrimary ? t("primaryOnly") : t("useSecondary")}
        </span>
      </div>
      <div className="flex items-center gap-1 sm:gap-2">
        <span className="text-endfield-text">{t("actualPower")}:</span>
        <span className="text-endfield-text-light">
          {solution.avgPower.toFixed(1)}w
        </span>
        <span
          className={`${solution.waste >= 0 ? "text-endfield-yellow" : "text-green-400"}`}
        >
          ({solution.waste >= 0 ? "+" : ""}
          {solution.waste.toFixed(1)})
        </span>
      </div>
      <div className="flex items-center gap-1 sm:gap-2">
        <span className="text-endfield-text">{t("cyclePeriod")}:</span>
        <span className="text-endfield-text-light">
          {solution.period > 0 ? formatTime(solution.period) : "--:--"}
        </span>
      </div>
      <div className="flex items-center gap-1 sm:gap-2">
        <span className="text-endfield-text">{t("minBatteryShort")}:</span>
        <span className="text-endfield-text-light">
          {solution.minBatteryPercent.toFixed(1)}%
        </span>
      </div>
      <div className="flex items-center gap-1 sm:gap-2">
        <span className="text-endfield-text">{t("variance")}:</span>
        <span className="text-endfield-text-light">
          {solution.variance.toFixed(2)}
        </span>
      </div>
      {phaseOffsetSummary && (
        <div className="col-span-2 flex items-center gap-1 sm:gap-2">
          <span className="text-endfield-text">{t("branchPhaseOffset")}:</span>
          <span className="text-endfield-text-light">{phaseOffsetSummary}</span>
        </div>
      )}
    </div>
  );
}
