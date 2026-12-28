/** 高级震荡中，自动结果只读，手动试算只在组件内生效。 */
import { useState } from "react";
import { useI18n } from "../../i18n";
import type { CalcParams, SolutionResult } from "../../types/calc";
import { PARAM_LIMITS } from "../../utils/constants";
import { inspectSolutionPhase } from "../../utils/simulation/inspectSolutionPhase";
import { normalizePhaseOffsetCells } from "../../utils/simulation/powerCycleSimulator";
export default function PhaseTrial({
  solution,
  params,
}: {
  solution: SolutionResult;
  params: CalcParams;
}) {
  const { t } = useI18n();
  const [trial, setTrial] = useState<{
    source: SolutionResult;
    offsets: number[];
    prefill: boolean;
    data?: ReturnType<typeof inspectSolutionPhase>;
  } | null>(null);
  const current =
    trial?.source === solution
      ? trial
      : {
          source: solution,
          offsets: (solution.oscillating ?? []).map((b) => b.phaseOffsetCells),
          prefill: false,
          data: undefined,
        };
  const { offsets, prefill, data } = current;
  const report = data?.report;
  const auto = solution.autoPhaseReport;
  if (auto || params.autoPhase === true) {
    if (!auto) return null;
    return (
      <output className="mt-2 block text-endfield-text">
        {t("phaseComparison", { n: auto.attempts })} ·{" "}
        {auto.baselineKj === null ? "—" : `${auto.baselineKj.toFixed(2)} kJ`} →{" "}
        {auto.steadyKj.toFixed(2)} kJ
        <span className="block">
          {t("branchPhaseOffset")} ·{" "}
          {solution.oscillating
            ?.map((branch, i) => `#${i + 1}: ${branch.phaseOffsetCells}`)
            .join(" / ")}
        </span>
      </output>
    );
  }
  return (
    <details className="mt-2 text-endfield-text">
      <summary className="cursor-pointer text-endfield-yellow">
        {t("phaseTrial")}
      </summary>
      <div className="flex flex-wrap gap-2 py-2">
        {offsets.map((offset, i) => (
          <label key={`branch-${i + 1}`}>
            #{i + 1}{" "}
            <input
              type="number"
              min={0}
              max={PARAM_LIMITS.MAX_PHASE_OFFSET_CELLS}
              className="w-14 bg-transparent border border-endfield-gray-light px-1"
              value={offset}
              onChange={(e) =>
                setTrial({
                  ...current,
                  offsets: offsets.map((v, j) =>
                    i === j ? normalizePhaseOffsetCells(e.target.value) : v,
                  ),
                  data: undefined,
                })
              }
            />
          </label>
        ))}
        <label>
          <input
            type="checkbox"
            checked={prefill}
            onChange={(e) =>
              setTrial({
                ...current,
                prefill: e.target.checked,
                data: undefined,
              })
            }
          />{" "}
          {t("phasePrefill")}
        </label>
        <button
          type="button"
          className="border border-endfield-yellow px-2"
          onClick={() =>
            setTrial({
              ...current,
              data: inspectSolutionPhase(params, solution, offsets, prefill),
            })
          }
        >
          {t("phaseRun")}
        </button>
      </div>
      {report ? (
        <output>
          {t("phaseFloors", {
            start: (report.startupMinJ / 1000).toFixed(2),
            steady:
              report.steadyMinJ === null
                ? "—"
                : (report.steadyMinJ / 1000).toFixed(2),
          })}{" "}
          {report.startupFailure && t("phaseColdFail")}{" "}
          {report.steadyFailure === "net_deficit"
            ? t("phaseDeficit")
            : report.steadyFailure
              ? t("phaseLow")
              : null}
        </output>
      ) : data ? (
        <output>{t("phaseUnavailable")}</output>
      ) : null}
    </details>
  );
}
