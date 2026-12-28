import assert from "node:assert/strict";
import { it } from "node:test";
import { phaseCandidates } from "./searchSolutionPhase";

it("当前相位优先，去重且最多 64 组", () => {
  for (const a of [[0], [0, 0], [0, 0, 0], [5, 4, 3]]) {
    const b = phaseCandidates(a);
    assert.deepEqual(b[0], a);
    assert.equal(new Set(b.map((x) => x.join())).size, b.length);
    assert.ok(b.length <= 64);
    assert.ok(b.some((x) => x[0] === 9));
  }
});

import { resolveFuel } from "../constants";
import { DEFAULT_PARAMS } from "../defaultParams";
import { FactoryDesigner } from "../FactoryDesigner";
import { inspectSolutionPhase } from "./inspectSolutionPhase";
import { searchSolutionPhase } from "./searchSolutionPhase";

it("武陵高容双支路优于同步，复核推荐及冷启动失败", () => {
  const params = {
    ...DEFAULT_PARAMS,
    targetPower: 10000,
    primaryFuelId: "wulingHigh",
    oscPools: [],
  };
  const fuel = resolveFuel("wulingHigh");
  assert.ok(fuel);
  const sample = new FactoryDesigner(params)
    .solveCandidates()
    .find((s) => s.oscillating?.length);
  assert.ok(sample);
  const make = (offset: number) => ({
    ...sample,
    effectiveParams: params,
    fuel,
    baseConfig: { ...sample.baseConfig, totalPower: 200 },
    oscillating: [0, 1].map(() => ({
      denominator: 24,
      phaseOffsetCells: offset,
      power: 0,
    })),
  });
  const solution = make(0);
  const r = searchSolutionPhase(params, solution);
  assert.ok(r?.best);
  console.log(r);
  assert.equal(r.baseline, 16.6);
  assert.ok(r.best.kj >= 67.8);
  const check = inspectSolutionPhase(params, solution, r.best.offsets);
  assert.ok(check.result.success);
  assert.equal(check.report?.startupFailure, null);
  assert.equal(check.report?.steadyFailure, null);
  assert.equal(searchSolutionPhase(params, make(9)), null);
  assert.equal(
    searchSolutionPhase(params, { ...solution, oscillating: [] }),
    null,
  );
});
