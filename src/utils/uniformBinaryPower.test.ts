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

  it("只覆盖标准武陵中容/高容；其它燃料、改过的燃料数值不支持", () => {
    assert.equal(
      (
        evaluateUniformBinary({
          targetPower: 5600,
          fuelId: "valleyHigh",
        }) as { reason: string }
      ).reason,
      "unsupported-fuel",
    );
    assert.equal(
      (
        evaluateUniformBinary({
          targetPower: 5600,
          fuelId: "wulingMid",
          fuelOverrides: { wulingMid: { power: 3300 } },
        }) as { reason: string }
      ).reason,
      "unsupported-fuel",
    );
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
