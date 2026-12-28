/** 候选准入前的有限错相搜索。仅重排系统支路，所有判断由同一产品仿真器完成。 */
import { GAME_CONFIG } from "../../config/game";
import { batteryMargin } from "../batteryMargin";
import type {
  PhaseReport,
  SimulateCycleResult,
  SimulateCycleSuccess,
} from "./powerCycleSimulator";

// 以零相位为施工基线。先错开相邻支路，再试逆序，池固定时单路也可错相。
function probes(n: number, hasPool: boolean) {
  const zero = Array<number>(n).fill(0);
  if (n === 1 && !hasPool) return [zero];
  const stagger = (step: number) =>
    zero.map((_, i) => (n === 1 ? step : ((n - i - 1) * step) % 17));
  const first = stagger(9);
  return [
    zero,
    first,
    n === 1 ? [4] : first.slice().reverse(),
    stagger(4),
    stagger(12),
  ].filter((v, i, a) => a.findIndex((x) => x.join() === v.join()) === i);
}

export function optimizePhase(
  n: number,
  hasPool: boolean,
  maxWaste: number,
  run: (
    offsets: number[],
    inspect: (report: PhaseReport) => void,
  ) => SimulateCycleResult,
): SimulateCycleResult {
  let winner: SimulateCycleSuccess | undefined;
  let best = -Infinity;
  let baselineKj: number | null = null;
  let attempts = 0;
  let failure: SimulateCycleResult = {
    success: false,
    reason: "battery_below_min",
  };
  for (const offsets of probes(n, hasPool)) {
    const reports: PhaseReport[] = [];
    const result = run(offsets, (r) => reports.push(r));
    attempts++;
    const report = reports[0];
    if (!result.success) {
      failure = result;
      if (result.reason === "period_too_long") break;
    }
    if (!report || report.steadyFailure === "net_deficit") break;
    if (result.success && (result.waste < 0 || result.waste > maxWaste))
      continue;
    if (
      result.success &&
      !report.startupFailure &&
      !report.steadyFailure &&
      report.steadyMinJ !== null
    ) {
      const margin = batteryMargin(
        (report.steadyMinJ * 100) / GAME_CONFIG.grid.batteryCapacity,
      );
      if (!margin) continue;
      if (attempts === 1) baselineKj = margin.kj;
      if (margin.kj > best + 1e-8) {
        winner = { ...result, phaseCells: offsets };
        best = margin.kj;
      }
      if (report.steadyMinJ >= GAME_CONFIG.grid.batteryCapacity) break;
    }
    // 长周期限制总重放成本。
    if (result.success && result.period > 1200 && attempts >= 2) break;
  }
  if (!winner) return failure;
  winner.autoPhaseReport = { baselineKj, steadyKj: best, attempts };
  return winner;
}
