import assert from "node:assert/strict";
import { it } from "node:test";
import { DEFAULT_PARAMS } from "../defaultParams";
import { FactoryDesigner } from "../FactoryDesigner";
import { inspectSolutionPhase } from "./inspectSolutionPhase";
import { optimizePhase } from "./optimizePhase";

it("实际候选可在淘汰前获救，逐项复核自动格数与储电日志", () => {
  const params = {
    ...DEFAULT_PARAMS,
    primaryFuelId: "wulingHigh",
    secondaryFuelId: "wulingMid",
    targetPower: 7665,
    autoPhase: true,
    phaseOffsetBranch4: 16,
  };
  const solutions = new FactoryDesigner(params).solveCandidates();
  let recovered = 0;
  for (const s of solutions) {
    const cells = s.oscillating?.map((b) => b.phaseOffsetCells);
    if (!cells?.length) continue;
    const r = s.autoPhaseReport;
    assert.ok(r);
    assert.ok(r.attempts <= 5);
    const check = inspectSolutionPhase(params, s, cells);
    assert.ok(check.result.success);
    assert.equal(check.result.minBattery, s.minBattery);
    assert.equal(check.report?.startupFailure, null);
    assert.equal(check.report?.steadyFailure, null);
    if (r.baselineKj === null) {
      const before = inspectSolutionPhase(
        params,
        s,
        cells.map(() => 0),
      );
      assert.ok(
        !before.result.success ||
          before.report?.startupFailure ||
          before.report?.steadyFailure,
      );
      recovered++;
    }
  }
  assert.ok(recovered > 0);
  assert.equal(params.phaseOffsetBranch4, 16);
  console.log({ recovered, total: solutions.length });
});
it("四路全失败不放行，禁用无效的长周期重试", () => {
  let count = 0;
  const failed = optimizePhase(4, true, 100, (cells, inspect) => {
    count++;
    assert.equal(cells.length, 4);
    assert.ok(cells.every((v) => v >= 0 && v <= 16));
    inspect({
      startupFailure: "battery_depleted_preheat",
      startupMinJ: -1,
      steadyFailure: null,
      steadyMinJ: 50000,
    });
    return { success: false, reason: "battery_depleted_preheat" };
  });
  assert.equal(failed.success, false);
  assert.equal(count, 5);
  count = 0;
  optimizePhase(2, true, 100, () => {
    count++;
    return { success: false, reason: "period_too_long" };
  });
  assert.equal(count, 1);
});
