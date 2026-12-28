/** 为选中方案生成有限的相位组合，先逐路扫描，再补充多路错相。 */
import { PARAM_LIMITS } from "../constants";

export function phaseCandidates(current: number[]) {
  const unique = new Map<string, number[]>();
  const add = (cells: number[]) => unique.set(cells.join(","), cells);
  add(current);
  const range = PARAM_LIMITS.MAX_PHASE_OFFSET_CELLS + 1;
  for (let cell = 0; cell < range; cell++) {
    for (let i = 0; i < current.length; i++)
      add(current.map((v, j) => (i === j ? cell : v)));
  }
  for (let step = 0; step < range; step++)
    add(current.map((_, i) => (i * step) % range));
  return Array.from(unique.values()).slice(0, 64);
}

import { GAME_CONFIG } from "../../config/game";
import type { CalcParams, SolutionResult } from "../../types/calc";
import { batteryMargin } from "../batteryMargin";
import { inspectSolutionPhase } from "./inspectSolutionPhase";

/** 以原方案为基准，只有通过产品冷启动和稳态检查的组合才能替代它。 */
export function searchSolutionPhase(
  params: CalcParams,
  solution: SolutionResult,
) {
  const original = (solution.oscillating ?? []).map((b) => b.phaseOffsetCells);
  if (!original.length) return null;
  const candidates = phaseCandidates(original);
  let baseline = 0;
  let best: { offsets: number[]; kj: number } | null = null;
  for (const [index, offsets] of candidates.entries()) {
    const { report, result } = inspectSolutionPhase(
      params,
      solution,
      offsets,
      false,
    );
    const margin = batteryMargin(
      report?.steadyMinJ == null
        ? null
        : (report.steadyMinJ * 100) / GAME_CONFIG.grid.batteryCapacity,
    );
    if (
      !margin ||
      !report ||
      report.startupFailure ||
      report.steadyFailure ||
      !result.success
    ) {
      if (index === 0) return null;
      continue;
    }
    if (index === 0) baseline = margin.kj;
    if (margin.kj > (best?.kj ?? baseline) + 1e-8)
      best = { offsets, kj: margin.kj };
  }
  return { baseline, best, count: candidates.length };
}
