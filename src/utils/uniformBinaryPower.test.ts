/**
 * 均匀二进制稳流计算单测（一句话定位：**把原文的公式、位串与边界钉成可复算的断言**）。
 *
 * 只测纯函数，不启动求解器；数值来源见
 * docs/dev-history/2026-12-28_均匀二进制稳流计算器_任务书.md 与资料内化评估。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  evaluateUniformBinary,
  type UniformBinaryInput,
  type UniformBinaryPlan,
  type UniformBinaryResult,
} from "./uniformBinaryPower";

const ok = (result: UniformBinaryResult): UniformBinaryPlan => {
  assert.equal(result.status, "ok");
  return result as UniformBinaryPlan;
};

describe("evaluateUniformBinary：原文例子与位串", () => {
  it("中容 5600 W：x=1080，12 位，低位在左 000111000010，可省略 111000010", () => {
    const plan = ok(
      evaluateUniformBinary({ targetPower: 5600, fuelId: "wulingMid" }),
    );
    assert.equal(plan.x, 1080);
    assert.equal(plan.bits, 12);
    assert.equal(plan.averagePower, 5600);
    assert.equal(plan.fullBeltPower, 64000);
    assert.equal(plan.msbBits, "010000111000");
    assert.equal(plan.lsbBits, "000111000010");
    assert.equal(plan.effectiveLsbBits, "111000010");
    assert.equal(plan.omittedLowZeros, 3);
    assert.equal(plan.poolCount, 2);
    assert.equal(plan.belowMinSafePower, false);
  });

  it("高容 10000 W：13 位；10000 = 200 + 5×1960", () => {
    const plan = ok(
      evaluateUniformBinary({ targetPower: 10000, fuelId: "wulingHigh" }),
    );
    assert.equal(plan.bits, 13);
    assert.equal(plan.x, 1960);
    assert.equal(plan.averagePower, 10000);
    assert.equal(plan.fullBeltPower, 128000);
    assert.equal(plan.lsbBits, "0001010111100");
    assert.equal(plan.effectiveLsbBits, "1010111100");
  });

  it("高容 4540 W 总负载不能直接与原文参考值比较", () => {
    const plan = ok(
      evaluateUniformBinary({ targetPower: 4540, fuelId: "wulingHigh" }),
    );
    assert.equal(plan.x, 868);
    assert.equal(plan.sourceMinPower, 4540);
    assert.equal(plan.projectMinPower, 4675);
    assert.equal(plan.belowMinSafePower, true);
    assert.equal(plan.netPower, 4340);
    assert.equal(plan.cycle.worstSwingJ, 98760);
    assert.equal(plan.belowBatteryReserve, true);
  });

  it("中容 770 W：等于原文标称，但低于本项目 5% 硬线推算，标出警告", () => {
    const plan = ok(
      evaluateUniformBinary({ targetPower: 770, fuelId: "wulingMid" }),
    );
    assert.equal(plan.x, 114);
    assert.equal(plan.sourceMinPower, 770);
    assert.equal(plan.projectMinPower, 1120);
    assert.equal(plan.minSafePower, 1120);
    assert.equal(plan.belowMinSafePower, true);
  });
});

describe("二进制储能口径与并发点火", () => {
  it("1000 W 总负载对应 800 W 净负载，最理想相位仍会跌破 5%", () => {
    const p = ok(
      evaluateUniformBinary({ targetPower: 1000, fuelId: "wulingMid" }),
    );
    assert.equal(p.netPower, 800);
    assert.equal(p.cycle.bestSwingJ, 96000);
    assert.equal(p.cycle.worstSwingJ, 97600);
    assert.equal(p.belowBatteryReserve, true);
    const shifted = ok(
      evaluateUniformBinary({
        targetPower: 1300,
        basePower: 500,
        fuelId: "wulingMid",
      }),
    );
    assert.equal(shifted.projectMinPower, 1420);
    assert.deepEqual(shifted.cycle, p.cycle);
  });
  it("实际多池峰值取决于点火间距；最高位也可能缺电", () => {
    const plan = (targetPower: number, fuelId = "wulingMid") =>
      ok(evaluateUniformBinary({ targetPower, fuelId }));
    assert.equal(plan(3250).poolCount, 1);
    assert.equal(plan(3400).poolCount, 2);
    assert.equal(plan(5600).cycle.worstSwingJ, 29200);
    const high = plan(41155, "wulingHigh");
    assert.equal(high.cycle.worstSwingJ, 117330);
    assert.equal(high.belowBatteryReserve, true);
    assert.equal(high.belowMinSafePower, false);
  });
  it("分开标注保守估算与逐档校验", () => {
    const p = ok(
      evaluateUniformBinary({ targetPower: 1115, fuelId: "wulingMid" }),
    );
    assert.equal(p.belowMinSafePower, true);
    assert.equal(p.belowBatteryReserve, false);
    assert.equal(
      ok(evaluateUniformBinary({ targetPower: 1120, fuelId: "wulingMid" }))
        .belowMinSafePower,
      false,
    );
  });
  it("不接收坏输入源、原型属性、非有限基准、伪 5 W 档位", () => {
    for (const override of [
      { inputSourceId: "broken" },
      { fuelId: "constructor" },
      { basePower: NaN },
      { basePower: -1 },
      { targetPower: 200.000000002 },
      { targetPower: 5600.000000001 },
    ]) {
      assert.equal(
        evaluateUniformBinary({
          targetPower: 5600,
          fuelId: "wulingMid",
          ...override,
        }).status,
        "unavailable",
      );
    }
  });
});

describe("evaluateUniformBinary：不可构造原因", () => {
  it("低于基地 200 W、等于 200 W 分别给出不同原因", () => {
    assert.equal(
      (
        evaluateUniformBinary({
          targetPower: 150,
          fuelId: "wulingMid",
        }) as { reason: string }
      ).reason,
      "below-core-power",
    );
    assert.equal(
      (
        evaluateUniformBinary({
          targetPower: 200,
          fuelId: "wulingMid",
        }) as { reason: string }
      ).reason,
      "no-residual",
    );
  });

  it("不是 5 W 步长时给出最接近的可构造目标", () => {
    const result = evaluateUniformBinary({
      targetPower: 5601,
      fuelId: "wulingMid",
    });
    assert.equal(result.status, "unavailable");
    if (result.status === "unavailable") {
      assert.equal(result.reason, "not-five-step");
      assert.deepEqual(result.nearestTargets, [5600, 5605]);
    }
  });

  it("超过单套上限时指定位数与上限", () => {
    const result = evaluateUniformBinary({
      targetPower: 20680,
      fuelId: "wulingMid",
    });
    assert.equal(result.status, "unavailable");
    if (result.status === "unavailable") {
      assert.equal(result.reason, "out-of-range");
      assert.equal(result.bits, 12);
      assert.equal(result.maxTargetPower, 20675);
    }
  });

  it("所有标准燃料都受支持，并给出各自的档位步进", () => {
    const ore = ok(evaluateUniformBinary({ targetPower: 205, fuelId: "ore" }));
    assert.equal(ore.bits, 6);
    assert.equal(ore.targetStep, 5);
    assert.equal(ore.x, 5);
    assert.equal(ore.netPower, 5);
    const valleyLow = ok(
      evaluateUniformBinary({ targetPower: 255, fuelId: "valleyLow" }),
    );
    assert.equal(valleyLow.bits, 7);
    assert.equal(valleyLow.targetStep, 55);
    assert.equal(valleyLow.x, 5);
    assert.equal(valleyLow.averagePower, 255);
    const valleyMid = ok(
      evaluateUniformBinary({ targetPower: 305, fuelId: "valleyMid" }),
    );
    assert.equal(valleyMid.bits, 7);
    assert.equal(valleyMid.targetStep, 105);
    assert.equal(valleyMid.x, 5);
    const valleyHigh = ok(
      evaluateUniformBinary({ targetPower: 255, fuelId: "valleyHigh" }),
    );
    assert.equal(valleyHigh.bits, 7);
    assert.equal(valleyHigh.targetStep, 55);
    assert.equal(valleyHigh.x, 1);
    const wulingLow = ok(
      evaluateUniformBinary({ targetPower: 205, fuelId: "wulingLow" }),
    );
    assert.equal(wulingLow.bits, 11);
    assert.equal(wulingLow.targetStep, 5);
    assert.equal(wulingLow.x, 1);
    assert.equal(wulingLow.sourceMinPower, null);
  });

  it("标准燃料上限与源矿/谷地稀疏档位按实际枚举处理", () => {
    const oreMax = ok(
      evaluateUniformBinary({ targetPower: 260, fuelId: "ore" }),
    );
    assert.equal(oreMax.bits, 6);
    assert.equal(oreMax.x, 60);
    assert.equal(
      (
        evaluateUniformBinary({
          targetPower: 265,
          fuelId: "ore",
        }) as { reason: string; maxTargetPower?: number }
      ).reason,
      "out-of-range",
    );
    const valleyLowMax = ok(
      evaluateUniformBinary({ targetPower: 1575, fuelId: "valleyLow" }),
    );
    assert.equal(valleyLowMax.x, 125);
    const missed = evaluateUniformBinary({
      targetPower: 260,
      fuelId: "valleyLow",
    });
    assert.equal(missed.status, "unavailable");
    if (missed.status === "unavailable") {
      assert.equal(missed.reason, "not-constructible");
      assert.equal(missed.targetStep, 55);
      assert.deepEqual(missed.nearestTargets, [255, 310]);
    }
    const valleyHighMissed = evaluateUniformBinary({
      targetPower: 5600,
      fuelId: "valleyHigh",
    });
    assert.equal(valleyHighMissed.status, "unavailable");
    if (valleyHighMissed.status === "unavailable") {
      assert.equal(valleyHighMissed.reason, "not-constructible");
      assert.deepEqual(valleyHighMissed.nearestTargets, [5590, 5645]);
    }
    const valleyHighMax = ok(
      evaluateUniformBinary({ targetPower: 7185, fuelId: "valleyHigh" }),
    );
    assert.equal(valleyHighMax.x, 127);
    const lowMax = ok(
      evaluateUniformBinary({ targetPower: 10435, fuelId: "wulingLow" }),
    );
    assert.equal(lowMax.x, 2047);
  });

  it("自定义燃料按实际整数功率/燃烧时长计算，并支持非 2 秒整倍燃烧时长", () => {
    const defaultCustom = ok(
      evaluateUniformBinary({
        targetPower: 355,
        fuelId: "customPrimary",
      }),
    );
    assert.equal(defaultCustom.bits, 5);
    assert.equal(defaultCustom.targetStep, 5);
    assert.equal(defaultCustom.x, 31);
    const oddBurn = ok(
      evaluateUniformBinary({
        targetPower: 255,
        fuelId: "customPrimary",
        fuelOverrides: { customPrimary: { power: 100, burnTime: 11 } },
      }),
    );
    assert.equal(oddBurn.bits, 4);
    assert.equal(oddBurn.targetStep, 55);
    assert.equal(oddBurn.averagePower, 255);
    assert.ok(oddBurn.cycle.worstSwingJ > 0);
  });

  it("未知燃料与改过的标准燃料数值仍不支持", () => {
    const cases: UniformBinaryInput[] = [
      { targetPower: 5600, fuelId: "none" },
      { targetPower: 5600, fuelId: "constructor" },
      {
        targetPower: 5600,
        fuelId: "wulingMid",
        fuelOverrides: { wulingMid: { power: 3300 } },
      },
      {
        targetPower: 5600,
        fuelId: "customPrimary",
        fuelOverrides: { customPrimary: { power: 100.5 } },
      },
    ];
    for (const input of cases) {
      assert.equal(
        (evaluateUniformBinary(input) as { reason: string }).reason,
        "unsupported-fuel",
      );
    }
  });

  it("封装机 0.1 个/秒不适用", () => {
    assert.equal(
      (
        evaluateUniformBinary({
          targetPower: 5600,
          fuelId: "wulingMid",
          inputSourceId: "packer",
        }) as { reason: string }
      ).reason,
      "unsupported-input-source",
    );
  });

  it("非数字目标给出 invalid-target 而不是抛错", () => {
    assert.equal(
      (
        evaluateUniformBinary({
          targetPower: Number.NaN,
          fuelId: "wulingMid",
        }) as { reason: string }
      ).reason,
      "invalid-target",
    );
  });
});
