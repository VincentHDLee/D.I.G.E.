/**
 * 发电方式判定规则单测。
 *   pnpm exec tsx --test src/utils/feedRatio/modePolicy.test.ts
 *
 * 这组用例守护一个已修复的真实 bug：
 * 从「比例发电」切到「震荡发电 / 自定义发电」后点计算，
 * 仍会沿用比例方案，因为当时只判断了"比例开关是否打开"。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CalcParams } from "../../types/calc";
import { DEFAULT_PARAMS } from "../defaultParams";
import {
  projectParamsForMode,
  shouldUseRatioCalculation,
  showsFuelConfig,
} from "./modePolicy";

const base: CalcParams = {
  ...DEFAULT_PARAMS,
  oscPools: [{ id: "p1", fuelId: "wulingMid", enabled: true, deviceLimit: 48 }],
  manualBaseLines: [{ id: "m1", fuelId: "wulingHigh", count: 1 }],
  autoPlanBasePools: true,
};

describe("shouldUseRatioCalculation：必须同时满足三个条件", () => {
  it("比例模式 + 开关打开 + 有方案 → 走比例", () => {
    assert.equal(shouldUseRatioCalculation("ratio", true, true), true);
  });

  it("切到震荡或自定义后，即使比例开关还开着也不走比例", () => {
    assert.equal(shouldUseRatioCalculation("oscillate", true, true), false);
    assert.equal(shouldUseRatioCalculation("custom", true, true), false);
  });

  it("比例模式但开关关闭、或没有方案 → 不走比例", () => {
    assert.equal(shouldUseRatioCalculation("ratio", false, true), false);
    assert.equal(shouldUseRatioCalculation("ratio", true, false), false);
  });
});

describe("projectParamsForMode：模式间输入隔离", () => {
  it("自定义模式保留常驻与震荡池", () => {
    const next = projectParamsForMode(base, "custom");
    assert.equal(next.oscPools?.length, 1);
    assert.equal(next.manualBaseLines?.length, 1);
    assert.equal(next.autoPlanBasePools, true);
    assert.equal(next, base, "自定义模式应原样返回同一对象");
  });

  it("震荡与比例模式都剥离常驻与震荡池", () => {
    for (const mode of ["oscillate", "ratio"] as const) {
      const next = projectParamsForMode(base, mode);
      assert.deepEqual(next.oscPools, [], `${mode} 应清空 oscPools`);
      assert.deepEqual(next.manualBaseLines, [], `${mode} 应清空常驻行`);
      assert.equal(next.autoPlanBasePools, false);
    }
  });

  it("剥离时不修改原参数", () => {
    const snapshot = JSON.stringify(base);
    projectParamsForMode(base, "ratio");
    assert.equal(JSON.stringify(base), snapshot);
  });
});

describe("showsFuelConfig：比例模式用行内主燃料点", () => {
  it("只有比例模式隐藏燃料配置", () => {
    assert.equal(showsFuelConfig("ratio"), false);
    assert.equal(showsFuelConfig("oscillate"), true);
    assert.equal(showsFuelConfig("custom"), true);
  });
});
