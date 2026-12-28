import assert from "node:assert/strict";
import { it } from "node:test";
import { resolveFuel } from "../constants";
import { DEFAULT_PARAMS } from "../defaultParams";
import { FactoryDesigner } from "../FactoryDesigner";
import { inspectSolutionPhase } from "./inspectSolutionPhase";
import { PowerCycleSimulator } from "./powerCycleSimulator";

const fuel =
  resolveFuel("wulingHigh") ??
  (() => {
    throw Error("wulingHigh");
  })();
const base = { totalPower: 200 };
const sim = (targetPower = 10000) =>
  new PowerCycleSimulator({
    targetPower,
    minBatteryPercent: 5,
    batteryCapacity: 100000,
    inputInterval: 2,
  });
const branches = (...offsets: number[]) =>
  offsets.map((phaseOffsetCells) => ({ denominator: 24, phaseOffsetCells }));
it("冷启动门槛与相对错相基线", () => {
  for (const [a, b, min] of [
    [0, 0, 21600],
    [9, 0, 72800],
  ]) {
    const r = sim().simulateCycle(base, branches(a, b), fuel);
    assert.ok(r.success);
    assert.equal(r.minBattery, min);
  }
  const early = sim(6000).simulateCycle(base, branches(8, 8), fuel);
  assert.ok(early.success);
  const late = sim(6000).simulateCycle(base, branches(9, 9), fuel);
  assert.ok(!late.success);
  assert.equal(late.reason, "battery_depleted_preheat");
});
function diagnose(target: number, offsets: number[], prefillOne = false) {
  const reports: import("./powerCycleSimulator").PhaseReport[] = [];
  sim(target).simulateCycle(base, branches(...offsets), fuel, {
    prefillOne,
    inspect: (r) => reports.push(r),
  });
  assert.equal(reports.length, 1);
  return reports[0];
}
it("整体平移稳态相同，错相提升51.2 kJ", () => {
  assert.equal(diagnose(10000, [0, 0]).steadyMinJ, 21600);
  assert.equal(diagnose(10000, [9, 9]).steadyMinJ, 21600);
  assert.equal(diagnose(10000, [9, 0]).steadyMinJ, 72800);
});
it("预填一颗可改变启动，空带9格缺4.4 kJ", () => {
  assert.equal(diagnose(6000, [8, 8]).startupMinJ, 7200);
  const cold = diagnose(6000, [9, 9]);
  assert.equal(cold.startupMinJ, -4400);
  assert.equal(cold.startupFailure, "battery_depleted_preheat");
  assert.equal(cold.steadyFailure, null);
  assert.equal(diagnose(6000, [9, 9], true).startupFailure, null);
});
it("净亏损不报告虚假的稳态电量", () => {
  assert.equal(diagnose(6000, [0]).steadyFailure, "net_deficit");
});
it("准入口每五格放两件，逐秒重放保留成串间隔", () => {
  const r = sim(300).simulateCycle(
    base,
    [
      {
        denominator: 2.5,
        localDenominator: 1,
        requiresLimiter: true,
        limiterK: 2,
      },
    ],
    { ...fuel, burnTime: 1 },
    { inspect: (x) => assert.equal(x.steadyFailure, null) },
  );
  assert.ok(r.success);
  assert.equal(r.period, 10);
  assert.deepEqual(r.burnStateLog[0], [1, 0, 1, 0, 0, 0, 0, 0, 0, 0]);
});
it("系统相位试算复现候选，自定义池保持零相位", () => {
  const params = {
    ...DEFAULT_PARAMS,
    targetPower: 8375,
    primaryFuelId: "wulingMid",
    secondaryFuelId: "wulingLow",
    oscPools: [
      {
        id: "p1",
        fuelId: "wulingHigh",
        enabled: true,
        deviceLimit: 48,
        maxPerMin: 0.5,
      },
    ],
  };
  const designer = new FactoryDesigner(params);
  const candidate = designer
    .solveCandidates()
    .find((s) => s.oscillating?.length);
  assert.ok(candidate);
  const check = inspectSolutionPhase(params, candidate, []);
  assert.ok(check.result.success);
  assert.equal(check.result.minBattery, candidate.minBattery);
  const changed = inspectSolutionPhase(params, candidate, [1]);
  assert.ok(changed.report);
  assert.equal(designer.poolBranches[0].phaseOffsetCells, 0);
  if (changed.result.success)
    assert.deepEqual(
      changed.result.burnStateLog.at(-1),
      candidate.burnStateLog.at(-1),
    );
});
