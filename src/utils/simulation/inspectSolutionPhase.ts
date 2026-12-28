/** 按选中方案复建支路，只改变系统相位。自定义池保留求解时的独立时序。 */
import type { CalcParams, SolutionResult } from "../../types/calc";
import { resolveFuel } from "../constants";
import { FactoryDesigner } from "../FactoryDesigner";
import {
  MAX_POOL_SIMULATION_DURATION,
  type PhaseReport,
} from "./powerCycleSimulator";
export function inspectSolutionPhase(
  params: CalcParams,
  solution: SolutionResult,
  offsets: number[],
  prefillOne = false,
) {
  const actual = solution.effectiveParams ?? params;
  const designer = new FactoryDesigner(actual);
  const system = (solution.oscillating ?? []).map((branch, i) => ({
    ...branch,
    phaseOffsetCells: offsets[i] ?? branch.phaseOffsetCells,
    fuel: branch.fuelId
      ? (resolveFuel(branch.fuelId, actual.fuelOverrides) ?? solution.fuel)
      : solution.fuel,
  }));
  const reports: PhaseReport[] = [];
  const result = designer.simulator.simulateCycle(
    { totalPower: solution.baseConfig.totalPower + designer.poolBandWatt },
    [...system, ...designer.poolBranches],
    solution.fuel,
    {
      maxPeriod:
        designer.poolBranches.length || designer.poolBandWatt
          ? MAX_POOL_SIMULATION_DURATION
          : undefined,
      prefillOne,
      inspect: (r) => reports.push(r),
    },
  );
  return { report: reports[0] ?? null, result };
}
