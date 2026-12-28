/**
 * 发电方式判定规则单测。
 *   pnpm exec tsx --test src/utils/modePolicy.test.ts
 *
 * 这组用例守护一个已修复的真实 bug：
 * 两种方式共用同一份 `CalcParams`，切回来时如果不做投影，
 * 上一个模式的震荡池与常驻行会串进本次计算。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CalcParams } from "../types/calc";
import { DEFAULT_PARAMS } from "./defaultParams";
import { projectParamsForMode } from "./modePolicy";

const base: CalcParams = {
  ...DEFAULT_PARAMS,
  oscPools: [{ id: "p1", fuelId: "wulingMid", enabled: true, deviceLimit: 48 }],
  manualBaseLines: [{ id: "m1", fuelId: "wulingHigh", count: 1 }],
  autoPlanBasePools: true,
};

describe("projectParamsForMode：模式间输入隔离", () => {
  it("自定义模式保留常驻与震荡池", () => {
    const next = projectParamsForMode(base, "custom");
    assert.equal(next.oscPools?.length, 1);
    assert.equal(next.manualBaseLines?.length, 1);
    assert.equal(next.autoPlanBasePools, true);
    assert.equal(next, base, "自定义模式应原样返回同一对象");
  });

  it("震荡模式剥离常驻与震荡池", () => {
    const next = projectParamsForMode(base, "oscillate");
    assert.deepEqual(next.oscPools, []);
    assert.deepEqual(next.manualBaseLines, []);
    assert.equal(next.autoPlanBasePools, false);
  });

  it("普通模式清零四路，回到高级后可恢复手动相位", () => {
    const manual = {
      ...base,
      phaseOffsetBranch1: 4,
      phaseOffsetBranch2: 7,
      phaseOffsetBranch3: 11,
      phaseOffsetBranch4: 16,
    };
    const automatic = { ...manual, autoPhase: true };
    const cells = (p: CalcParams) => [
      p.phaseOffsetBranch1,
      p.phaseOffsetBranch2,
      p.phaseOffsetBranch3,
      p.phaseOffsetBranch4,
    ];
    for (const input of [manual, automatic]) {
      const standard = projectParamsForMode(input, "oscillate");
      assert.equal(standard.autoPhase, false);
      assert.deepEqual(cells(standard), [0, 0, 0, 0]);
      const advanced = projectParamsForMode(input, "custom");
      assert.equal(advanced.autoPhase, input.autoPhase);
      assert.deepEqual(cells(advanced), [4, 7, 11, 16]);
    }
  });

  it("剥离时不修改原参数", () => {
    const snapshot = JSON.stringify(base);
    projectParamsForMode(base, "oscillate");
    assert.equal(JSON.stringify(base), snapshot);
  });
});
