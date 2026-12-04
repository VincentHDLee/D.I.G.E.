/**
 * 池限流器选档单测。
 *   pnpm exec tsx --test src/utils/feedRatio/poolGateOptions.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  choosePoolRate,
  choosePoolRateDown,
  isLatticeDenominator,
} from "./poolGateOptions";

describe("isLatticeDenominator", () => {
  it("接受 2^a·3^b", () => {
    for (const value of [1, 2, 3, 4, 6, 8, 9, 12, 16, 18, 24, 27, 32, 36]) {
      assert.equal(isLatticeDenominator(value), true, `${value} 应合法`);
    }
  });

  it("拒绝含其它质因子的分母", () => {
    for (const value of [5, 7, 10, 15, 20, 22.5, 0, -3]) {
      assert.equal(isLatticeDenominator(value), false, `${value} 应非法`);
    }
  });
});

describe("choosePoolRate：精确表达", () => {
  it("4/3 只能靠准入口 12 分 + D=9", () => {
    const choice = choosePoolRate(4 / 3, true);
    assert.ok(choice);
    assert.equal(choice.limiterPerMin, 12);
    assert.equal(choice.denominator, 9);
    assert.equal(choice.usesGate, true);
    assert.ok(Math.abs(choice.ratePerMin - 4 / 3) < 1e-12);
  });

  it("禁止准入口时 4/3 无解", () => {
    assert.equal(choosePoolRate(4 / 3, false), null);
  });

  it("1.25 优先用无准入口的 D=24", () => {
    const choice = choosePoolRate(1.25, true);
    assert.ok(choice);
    assert.equal(choice.limiterPerMin, 30);
    assert.equal(choice.denominator, 24);
    assert.equal(choice.usesGate, false);
  });

  it("满速 1.5 不该用余量表达（常驻带负责，D=20 不是 2^a·3^b）", () => {
    // 30/20 的 20 含质因子 5，不属于分母格；满速由常驻带表达，不进余量支路
    assert.equal(choosePoolRate(1.5, false), null);
    const withGate = choosePoolRate(1.5, true);
    assert.ok(withGate);
    assert.equal(withGate.denominator, 4);
    assert.equal(withGate.limiterPerMin, 6);
  });

  it("无效输入返回 null", () => {
    for (const value of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.equal(choosePoolRate(value, true), null);
    }
  });
});

describe("choosePoolRateDown：向下取档不超过申请", () => {
  it("申请 1.3 时取到 ≤1.3 的可表达速率", () => {
    const choice = choosePoolRateDown(1.3, false);
    assert.ok(choice);
    assert.ok(choice.ratePerMin <= 1.3 + 1e-12);
    // 无准入口时最近的是 30/24 = 1.25
    assert.ok(Math.abs(choice.ratePerMin - 1.25) < 1e-9);
  });

  it("允许准入口时更贴近目标", () => {
    const withoutGate = choosePoolRateDown(1.3, false);
    const withGate = choosePoolRateDown(1.3, true);
    assert.ok(withoutGate && withGate);
    assert.ok(
      withGate.ratePerMin >= withoutGate.ratePerMin - 1e-12,
      "允许准入口不应更差",
    );
  });

  it("永远不超过申请值", () => {
    for (const rate of [0.31, 0.9, 1.07, 2.42, 3.75]) {
      const choice = choosePoolRateDown(rate, true);
      assert.ok(choice, `${rate} 应有候选`);
      assert.ok(choice.ratePerMin <= rate + 1e-12, `${rate} 超过申请`);
    }
  });
});
