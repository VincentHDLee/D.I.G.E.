/**
 * P0 步骤 2：分母匹配接入物品准入口。
 *   pnpm exec tsx --test src/utils/feedRatio/poolGateBudget.test.ts
 *
 * 只验证「匹配层」：给定瓦数能否找到带准入口的档位，以及设备成本是否计入准入口。
 * 池支路真正使用档位属于步骤 3。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveFuel } from "../constants";
import {
  DEVICE_COST,
  deviceCostOfDenominator,
  matchDenominator,
  perMinuteToWatt,
} from "../oscBudget";

const mid = resolveFuel("wulingMid");
const high = resolveFuel("wulingHigh");

describe("matchDenominator：默认行为不变", () => {
  it("未开启 gateAllowed 时不返回准入口档位", () => {
    assert.ok(mid);
    const match = matchDenominator(mid, 2666);
    assert.ok(match);
    assert.equal(match.limiterPerMin, 30);
  });

  it("设备成本不含准入口", () => {
    assert.ok(mid);
    const match = matchDenominator(mid, 2666);
    assert.ok(match);
    const withoutGate = deviceCostOfDenominator(match.denominator);
    assert.ok(withoutGate);
    assert.equal(match.deviceCost, withoutGate.total);
  });
});

describe("matchDenominator：开启准入口", () => {
  it("4/3 个/分 可以靠准入口 12 分 + D=9 命中", () => {
    assert.ok(mid);
    // 4/3 个/分 对应瓦数
    const target = perMinuteToWatt(mid, 4 / 3);
    const match = matchDenominator(mid, target, {
      gateAllowed: true,
      mode: "down",
    });
    assert.ok(match);
    assert.equal(match.limiterPerMin, 12);
    assert.equal(match.denominator, 9);
    assert.ok(Math.abs(match.watt - target) < 1e-6);
  });

  it("启用准入口时设备成本计入限流器", () => {
    assert.ok(mid);
    const target = perMinuteToWatt(mid, 4 / 3);
    const match = matchDenominator(mid, target, {
      gateAllowed: true,
      mode: "down",
    });
    assert.ok(match);
    // 成本必须与"实际选中的分母 + 是否用准入口"一致
    const expected = deviceCostOfDenominator(
      match.denominator,
      match.limiterPerMin !== 30,
    );
    assert.ok(expected);
    assert.equal(match.deviceCost, expected.total);
    assert.ok(
      match.deviceCost >= DEVICE_COST.limiter,
      "含准入口的方案成本应至少包含限流器",
    );
  });

  it("同精度时优先不使用准入口", () => {
    assert.ok(high);
    // 1.25 个/分 = 30/24，无准入口即可命中
    const target = perMinuteToWatt(high, 1.25);
    const match = matchDenominator(high, target, {
      gateAllowed: true,
      mode: "down",
    });
    assert.ok(match);
    assert.equal(match.limiterPerMin, 30);
    assert.equal(match.denominator, 24);
  });

  it("gateAllowed 不会让结果超过目标（down 模式）", () => {
    assert.ok(mid);
    for (const perMin of [0.31, 0.9, 1.07, 2.42]) {
      const target = perMinuteToWatt(mid, perMin);
      const match = matchDenominator(mid, target, {
        gateAllowed: true,
        mode: "down",
      });
      assert.ok(match, `${perMin} 应有候选`);
      assert.ok(
        match.watt <= target + 1e-6,
        `${perMin} 命中结果 ${match.watt} 超过目标 ${target}`,
      );
    }
  });
});
