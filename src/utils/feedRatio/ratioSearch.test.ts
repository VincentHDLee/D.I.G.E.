/**
 * 比例投料 M2 单测：纹波、供给、灯色、求解。
 *   pnpm exec tsx --test src/utils/feedRatio/ratioSearch.test.ts
 *
 * 已知案例的期望值来自对现有求解器的实测对照：
 * `8515 / 中武:高武 1:1` 的首选方案（8555.56 W / 浪费 40.56 W / 15:16）
 * 与既有 57 候选探针的排名第一完全一致。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { solveSeparateFeed } from "./ratioSearch";
import {
  aggregateRippleJ,
  lanesAboveFloor,
  physicsOf,
  rippleFloorPerMin,
  usableJoules,
} from "./ripple";
import {
  evaluateSupply,
  importOreCapacityPerMin,
  localOreBudget,
} from "./supply";
import { classifyLight } from "./trafficLight";

const near = (actual: number, expected: number, eps = 0.01) =>
  assert.ok(
    Math.abs(actual - expected) < eps,
    `期望 ${expected}，实际 ${actual}`,
  );

describe("ripple：可用电量与纹波下限", () => {
  it("可用电量 = 容量 ×(1 − 最低电量)", () => {
    near(usableJoules(), 95000, 1);
  });

  it("高谷单件能量低于可用电量，下限为 0", () => {
    const physics = physicsOf("valleyHigh");
    assert.ok(physics);
    near(physics.energyJ, 44000, 1);
    assert.equal(rippleFloorPerMin(physics), 0);
  });

  it("中武与高武的下限与推导一致", () => {
    const mid = physicsOf("wulingMid");
    const high = physicsOf("wulingHigh");
    assert.ok(mid && high);
    near(rippleFloorPerMin(mid), 0.38672, 1e-4);
    near(rippleFloorPerMin(high), 0.94336, 1e-4);
  });

  it("低于下限的通道被拒绝", () => {
    const resolve = (id: string) => physicsOf(id);
    assert.equal(
      lanesAboveFloor([{ fuelId: "wulingMid", ratePerMin: 0.2 }], resolve),
      false,
    );
    assert.equal(
      lanesAboveFloor([{ fuelId: "wulingMid", ratePerMin: 0.5 }], resolve),
      true,
    );
  });

  it("聚合纹波按通道累加，满速通道为 0", () => {
    const resolve = (id: string) => physicsOf(id);
    near(
      aggregateRippleJ([{ fuelId: "wulingMid", ratePerMin: 1.5 }], resolve),
      0,
      1,
    );
    near(
      aggregateRippleJ([{ fuelId: "wulingMid", ratePerMin: 0.75 }], resolve),
      64000,
      1,
    );
  });
});

describe("supply：先查运力再查矿量", () => {
  it("地区矿预算与可运量", () => {
    assert.equal(localOreBudget("wuling"), 600);
    assert.equal(localOreBudget("valley"), 560);
    assert.equal(importOreCapacityPerMin(), 50);
  });

  it("本地够用时不需要跨区", () => {
    const result = evaluateSupply(600, "wuling", false);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.usage.importOrePerMin, 0);
      assert.equal(result.usage.localOreUsedPerMin, 600);
    }
  });

  it("超出本地且不允许跨区 → supply-exhausted", () => {
    const result = evaluateSupply(650, "wuling", false);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, "supply-exhausted");
  });

  it("允许跨区且运力够 → 只补差额", () => {
    const result = evaluateSupply(650, "wuling", true);
    assert.equal(result.ok, true);
    if (result.ok) {
      near(result.usage.importOrePerMin, 50);
      near(result.usage.importTransferValue, 25);
    }
  });

  it("远区有矿但运力不足 → transfer-cap-exceeded", () => {
    const result = evaluateSupply(651, "wuling", true);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, "transfer-cap-exceeded");
  });
});

describe("trafficLight：红黄绿", () => {
  it("无跨区为绿", () => {
    assert.equal(
      classifyLight({
        importOrePerMin: 0,
        importTransferValue: 0,
        powerSharePct: 0,
        overBudget: false,
      }),
      "green",
    );
  });

  it("有跨区但未触红线为黄", () => {
    assert.equal(
      classifyLight({
        importOrePerMin: 10,
        importTransferValue: 5,
        powerSharePct: 5,
        overBudget: false,
      }),
      "yellow",
    );
  });

  it("运值超限、功率占比超限或超预算均为红", () => {
    const base = {
      importOrePerMin: 10,
      importTransferValue: 5,
      powerSharePct: 5,
      overBudget: false,
    };
    assert.equal(classifyLight({ ...base, importTransferValue: 26 }), "red");
    assert.equal(classifyLight({ ...base, powerSharePct: 21 }), "red");
    assert.equal(classifyLight({ ...base, overBudget: true }), "red");
  });
});

describe("ratioSearch：输入校验", () => {
  it("少于两种燃料、零份额、重复燃料、未知燃料均拒绝", () => {
    const base = { region: "wuling" as const, targetPowerW: 8305 };
    assert.equal(
      solveSeparateFeed({
        ...base,
        parts: [{ fuelId: "wulingMid", share: 1 }],
      }).failure,
      "ratio-invalid",
    );
    assert.equal(
      solveSeparateFeed({
        ...base,
        parts: [
          { fuelId: "wulingMid", share: 0 },
          { fuelId: "wulingHigh", share: 1 },
        ],
      }).failure,
      "ratio-invalid",
    );
    assert.equal(
      solveSeparateFeed({
        ...base,
        parts: [
          { fuelId: "wulingMid", share: 1 },
          { fuelId: "wulingMid", share: 1 },
        ],
      }).failure,
      "ratio-invalid",
    );
    assert.equal(
      solveSeparateFeed({
        ...base,
        parts: [
          { fuelId: "nope", share: 1 },
          { fuelId: "wulingHigh", share: 1 },
        ],
      }).failure,
      "ratio-invalid",
    );
  });
});

describe("ratioSearch：可池落地标记", () => {
  it("1:1:1 的精确解可以用震荡池落地", () => {
    const result = solveSeparateFeed({
      region: "wuling",
      parts: [
        { fuelId: "valleyHigh", share: 1 },
        { fuelId: "wulingMid", share: 1 },
        { fuelId: "wulingHigh", share: 1 },
      ],
      targetPowerW: 8515,
    });
    const exact = result.plans.find((p) => p.ratioDeviationPct === 0);
    assert.ok(exact);
    assert.equal(exact.poolExpressible, true);
  });

  it("武陵电池 1:1 在 8200–9600 W 区间**可以**用池落地（准入口已接入）", () => {
    // 该区间原先无解，因为速率落在 4/3 一类格点上；补上池准入口后已可落地。
    const result = solveSeparateFeed({
      region: "wuling",
      parts: [
        { fuelId: "wulingMid", share: 1 },
        { fuelId: "wulingHigh", share: 1 },
      ],
      targetPowerW: 8515,
    });
    assert.ok(result.plans.length > 0);
    assert.ok(
      result.plans.some((plan) => plan.poolExpressible),
      "至少应有一个可精确复现的方案",
    );
  });

  it("关闭准入口后同一区间又回到不可落地", () => {
    const result = solveSeparateFeed({
      region: "wuling",
      parts: [
        { fuelId: "wulingMid", share: 1 },
        { fuelId: "wulingHigh", share: 1 },
      ],
      targetPowerW: 8515,
      excludeItemGateLimiter: true,
    });
    assert.equal(
      result.plans.every((plan) => plan.poolExpressible === false),
      true,
    );
  });
});

describe("ratioSearch：准入口双重校验", () => {
  const midHigh = [
    { fuelId: "wulingMid", share: 1 },
    { fuelId: "wulingHigh", share: 1 },
  ];

  it("武陵 + 排除准入口开关 → 拿不到 4/3，并给出开关告警", () => {
    const result = solveSeparateFeed({
      region: "wuling",
      parts: midHigh,
      targetPowerW: 8305,
      excludeItemGateLimiter: true,
    });
    assert.ok(
      result.warnings?.some((w) => w.code === "gate-disabled-by-switch"),
    );
    const exactGatePlan = result.plans.some(
      (plan) =>
        Math.abs(plan.powerW - 8733.33) < 0.05 && plan.ratioDeviationPct === 0,
    );
    assert.equal(exactGatePlan, false);
  });

  it("谷地 + 允许开关 → 地区规则仍然否决，并给出版区告警", () => {
    const result = solveSeparateFeed({
      region: "valley",
      parts: midHigh,
      targetPowerW: 8305,
    });
    const warning = result.warnings?.find(
      (w) => w.code === "gate-region-blocked",
    );
    assert.ok(warning);
    assert.deepEqual(warning.fuelIds.sort(), ["wulingHigh", "wulingMid"]);
  });

  it("武陵 + 允许开关 → 无告警", () => {
    const result = solveSeparateFeed({
      region: "wuling",
      parts: midHigh,
      targetPowerW: 8305,
    });
    assert.equal(result.warnings, undefined);
  });
});

describe("ratioSearch：已知案例", () => {
  const midHigh = [
    { fuelId: "wulingMid", share: 1 },
    { fuelId: "wulingHigh", share: 1 },
  ];

  it("8305 W：容差内首选 16:15，浪费 72.78 W", () => {
    const result = solveSeparateFeed({
      region: "wuling",
      parts: midHigh,
      targetPowerW: 8305,
    });
    assert.ok(result.plans.length > 0);
    const first = result.plans[0];
    near(first.powerW, 8377.78, 0.05);
    near(first.wasteW, 72.78, 0.05);
    near(first.ratioDeviationPct, 6.67, 0.05);
    assert.equal(first.light, "green");
    assert.equal(first.evidence, "derived");
    assert.equal(first.lanes.length, 2);
  });

  it("8305 W：严格容差只保留精确 1:1", () => {
    const result = solveSeparateFeed({
      region: "wuling",
      parts: midHigh,
      targetPowerW: 8305,
      ratioTolerancePct: 0,
    });
    assert.equal(result.plans.length, 1);
    const only = result.plans[0];
    near(only.powerW, 8733.33, 0.05);
    near(only.wasteW, 428.33, 0.05);
    assert.equal(only.ratioDeviationPct, 0);
  });

  it("8515 W：与既有求解器首选一致（8555.56 / 40.56）", () => {
    const result = solveSeparateFeed({
      region: "wuling",
      parts: midHigh,
      targetPowerW: 8515,
    });
    const first = result.plans[0];
    near(first.powerW, 8555.56, 0.05);
    near(first.wasteW, 40.56, 0.05);
  });

  it("1:1:1 @8515：精确比例排在容差解之前", () => {
    const result = solveSeparateFeed({
      region: "wuling",
      parts: [
        { fuelId: "valleyHigh", share: 1 },
        { fuelId: "wulingMid", share: 1 },
        { fuelId: "wulingHigh", share: 1 },
      ],
      targetPowerW: 8515,
    });
    const first = result.plans[0];
    near(first.powerW, 9116.67, 0.05);
    near(first.wasteW, 601.67, 0.05);
    assert.equal(first.ratioDeviationPct, 0);
    assert.equal(first.lanes.length, 3);
  });

  it("谷地基地：武陵电池无准入口，拿不到 4/3 的零纹波解", () => {
    const result = solveSeparateFeed({
      region: "valley",
      parts: midHigh,
      targetPowerW: 8305,
    });
    // 武陵基地可以靠准入口拿到 4/3（8733.33 W、比例精确、纹波合格）；
    // 谷地禁止给武陵电池上准入口，因此只能得到依赖相位交错的解。
    const zeroRippleExact = result.plans.some(
      (plan) =>
        Math.abs(plan.powerW - 8733.33) < 0.05 && plan.ratioDeviationPct === 0,
    );
    assert.equal(zeroRippleExact, false);
    assert.ok(result.plans.every((plan) => plan.evidence !== "derived"));
  });
});
