/**
 * 比例方案 → 求解参数 的投影单测。
 *   pnpm exec tsx --test src/utils/feedRatio/toCalcParams.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CalcParams } from "../../types/calc";
import { DEFAULT_PARAMS } from "../defaultParams";
import { solveSeparateFeed } from "./ratioSearch";
import { feedPlanMatchesParams, paramsFromFeedPlan } from "./toCalcParams";

const base: CalcParams = {
  ...DEFAULT_PARAMS,
  targetPower: 8515,
  primaryFuelId: "wulingMid",
  secondaryFuelId: "none",
  factoryRegion: "wuling",
  oscPools: [
    { id: "old", fuelId: "wulingLow", enabled: true, deviceLimit: 48 },
  ],
  manualBaseLines: [{ id: "m1", fuelId: "wulingLow", count: 2 }],
  autoPlanBasePools: true,
};

describe("paramsFromFeedPlan：把比例方案落成求解参数", () => {
  it("三燃料 1:1:1 生成三个池，速率与方案一致", () => {
    const solution = solveSeparateFeed({
      region: "wuling",
      parts: [
        { fuelId: "valleyHigh", share: 1 },
        { fuelId: "wulingMid", share: 1 },
        { fuelId: "wulingHigh", share: 1 },
      ],
      targetPowerW: 8515,
    });
    const plan = solution.plans[0];
    assert.ok(plan);

    const next = paramsFromFeedPlan(base, plan);
    assert.equal(next.oscPools?.length, 3);
    for (const pool of next.oscPools ?? []) {
      assert.equal(pool.enabled, true);
      assert.equal(pool.lockFeedRate, true);
      assert.ok((pool.maxPerMin ?? 0) > 0);
    }
    // 主燃料按速率降序，高武最高
    assert.equal(next.primaryFuelId, "wulingHigh");
  });

  it("关闭自动补齐并清空手动常驻，避免求解器另插基础行", () => {
    const solution = solveSeparateFeed({
      region: "wuling",
      parts: [
        { fuelId: "wulingMid", share: 1 },
        { fuelId: "wulingHigh", share: 1 },
      ],
      targetPowerW: 8305,
    });
    const plan = solution.plans[0];
    assert.ok(plan);

    const next = paramsFromFeedPlan(base, plan);
    assert.equal(next.autoPlanBasePools, false);
    assert.deepEqual(next.manualBaseLines, []);
    assert.equal(next.secondaryFuelId, "none");
    // 原有池被整体替换，不会残留旧配置
    assert.equal(
      next.oscPools?.some((pool) => pool.id === "old"),
      false,
    );
  });

  it("同燃料的多条支路合并成一个池", () => {
    const solution = solveSeparateFeed({
      region: "valley",
      parts: [
        { fuelId: "wulingMid", share: 1 },
        { fuelId: "wulingHigh", share: 1 },
      ],
      targetPowerW: 8305,
    });
    const plan = solution.plans[0];
    assert.ok(plan);
    assert.ok(plan.lanes.length >= 2);

    const next = paramsFromFeedPlan(base, plan);
    const fuelIds = (next.oscPools ?? []).map((pool) => pool.fuelId);
    assert.equal(new Set(fuelIds).size, fuelIds.length, "池的燃料必须互不重复");
  });

  it("设备预算可覆盖，id 前缀可配置", () => {
    const solution = solveSeparateFeed({
      region: "wuling",
      parts: [
        { fuelId: "wulingMid", share: 1 },
        { fuelId: "wulingHigh", share: 1 },
      ],
      targetPowerW: 8305,
    });
    const plan = solution.plans[0];
    assert.ok(plan);

    const next = paramsFromFeedPlan(base, plan, {
      deviceBudget: 12,
      idPrefix: "demo",
    });
    for (const pool of next.oscPools ?? []) {
      assert.equal(pool.deviceLimit, 12);
      assert.ok(pool.id.startsWith("demo-"));
    }
  });

  it("用户指定的主燃料优先于按速率推断", () => {
    const solution = solveSeparateFeed({
      region: "wuling",
      parts: [
        { fuelId: "wulingMid", share: 1 },
        { fuelId: "wulingHigh", share: 1 },
      ],
      targetPowerW: 8305,
    });
    const plan = solution.plans[0];
    assert.ok(plan);
    const next = paramsFromFeedPlan(base, plan, { primaryFuelId: "wulingMid" });
    assert.equal(next.primaryFuelId, "wulingMid");
  });

  it("指定的主燃料不在方案里时回退到自动推断", () => {
    const solution = solveSeparateFeed({
      region: "wuling",
      parts: [
        { fuelId: "wulingMid", share: 1 },
        { fuelId: "wulingHigh", share: 1 },
      ],
      targetPowerW: 8305,
    });
    const plan = solution.plans[0];
    assert.ok(plan);
    const next = paramsFromFeedPlan(base, plan, { primaryFuelId: "valleyLow" });
    assert.notEqual(next.primaryFuelId, "valleyLow");
  });

  it("不修改传入的基础参数", () => {
    const solution = solveSeparateFeed({
      region: "wuling",
      parts: [
        { fuelId: "wulingMid", share: 1 },
        { fuelId: "wulingHigh", share: 1 },
      ],
      targetPowerW: 8305,
    });
    const plan = solution.plans[0];
    assert.ok(plan);

    const snapshot = JSON.stringify(base);
    paramsFromFeedPlan(base, plan);
    assert.equal(JSON.stringify(base), snapshot);
  });
});

describe("feedPlanMatchesParams：反向校验", () => {
  const solution = solveSeparateFeed({
    region: "wuling",
    parts: [
      { fuelId: "wulingMid", share: 1 },
      { fuelId: "wulingHigh", share: 1 },
    ],
    targetPowerW: 8305,
  });
  const plan = solution.plans[0];

  it("投影出的参数能被识别为同一方案", () => {
    assert.ok(plan);
    const next = paramsFromFeedPlan(base, plan);
    assert.equal(feedPlanMatchesParams(plan, next), true);
  });

  it("速率被改动后不再匹配", () => {
    assert.ok(plan);
    const next = paramsFromFeedPlan(base, plan);
    const tampered: CalcParams = {
      ...next,
      oscPools: (next.oscPools ?? []).map((pool, index) =>
        index === 0 ? { ...pool, maxPerMin: (pool.maxPerMin ?? 0) + 1 } : pool,
      ),
    };
    assert.equal(feedPlanMatchesParams(plan, tampered), false);
  });

  it("池数量不同则不匹配", () => {
    assert.ok(plan);
    const next = paramsFromFeedPlan(base, plan);
    const fewer: CalcParams = {
      ...next,
      oscPools: (next.oscPools ?? []).slice(1),
    };
    assert.equal(feedPlanMatchesParams(plan, fewer), false);
  });
});
