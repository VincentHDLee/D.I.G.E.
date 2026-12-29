import assert from "node:assert/strict";
import { it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { CalcParams } from "../types/calc";
import { DEFAULT_PARAMS } from "../utils/defaultParams";
import { type CalculationState, useCalculation } from "./useCalculation";

it("常规、随机及外部参数计算统一投影，输入快照保留四路", () => {
  for (const feedMode of ["oscillate", "custom"] as const) {
    const params = {
      ...DEFAULT_PARAMS,
      autoPhase: true,
      phaseOffsetBranch1: 3,
      phaseOffsetBranch2: 6,
      phaseOffsetBranch3: 9,
      phaseOffsetBranch4: 12,
    };
    const snapshots: CalcParams[] = [];
    const calls: CalcParams[] = [];
    let actions!: CalculationState;
    function Harness() {
      actions = useCalculation({
        params,
        feedMode,
        setParams: () => {},
        recordCalcInput: (p) => snapshots.push(p),
        autoCalculatePendingRef: { current: false },
        solver: {
          runCalculation: async (p, onAccepted) => {
            assert.ok(p);
            calls.push(p);
            onAccepted?.();
          },
        },
      });
      return null;
    }
    renderToStaticMarkup(createElement(Harness));
    actions.runNow();
    actions.randomise();
    actions.calculate({ ...params, phaseOffsetBranch4: 16 });
    assert.equal(calls.length, 3);
    assert.deepEqual(
      snapshots.map((p) => p.phaseOffsetBranch4),
      [12, 12, 16],
    );
    for (const [index, p] of calls.entries()) {
      assert.equal(p.autoPhase, feedMode === "custom");
      assert.deepEqual(
        [
          p.phaseOffsetBranch1,
          p.phaseOffsetBranch2,
          p.phaseOffsetBranch3,
          p.phaseOffsetBranch4,
        ],
        feedMode === "custom" ? [3, 6, 9, index === 2 ? 16 : 12] : [0, 0, 0, 0],
      );
      assert.equal(p.targetPower, snapshots[index].targetPower);
    }
  }
});

it("二进制稳流模式不调用求解器，也不记录求解输入快照", () => {
  const params = { ...DEFAULT_PARAMS };
  const snapshots: CalcParams[] = [];
  const calls: CalcParams[] = [];
  let actions!: CalculationState;
  function Harness() {
    actions = useCalculation({
      params,
      feedMode: "binary",
      setParams: () => {},
      recordCalcInput: (p) => snapshots.push(p),
      autoCalculatePendingRef: { current: false },
      solver: {
        runCalculation: async (p) => {
          assert.ok(p);
          calls.push(p);
        },
      },
    });
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  actions.runNow();
  actions.randomise();
  actions.calculate({ ...params, targetPower: 5600 });
  assert.equal(calls.length, 0);
  assert.equal(snapshots.length, 0);
});
