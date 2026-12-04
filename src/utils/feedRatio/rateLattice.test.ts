/**
 * 速率格单测。
 *   pnpm exec tsx --test src/utils/feedRatio/rateLattice.test.ts
 *
 * 规模断言的作用：分母规则一旦被改动（例如新增准入口档位或改分母形式），
 * 这些数字会变化并立即报错，避免"静默换了一套可行解"。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildRateOptions,
  clearRateLatticeCache,
  reduceFraction,
} from "./rateLattice";

const MID_BURN = 40;

function fractionOf(option: { numerator: number; denominator: number }) {
  return option.numerator / option.denominator;
}

describe("reduceFraction", () => {
  it("约分并保证分母为正", () => {
    assert.deepEqual(reduceFraction(6, 4), { numerator: 3, denominator: 2 });
    assert.deepEqual(reduceFraction(30, 45), { numerator: 2, denominator: 3 });
    assert.deepEqual(reduceFraction(-6, 4), { numerator: -3, denominator: 2 });
    assert.deepEqual(reduceFraction(0, 7), { numerator: 0, denominator: 1 });
  });

  it("非法输入抛错而不是静默返回", () => {
    assert.throws(() => reduceFraction(1, 0));
    assert.throws(() => reduceFraction(Number.NaN, 1));
  });
});

describe("buildRateOptions：规模锁定", () => {
  it("允许限速时 40s 燃料的分支数", () => {
    clearRateLatticeCache();
    assert.equal(buildRateOptions(MID_BURN, 1, true).length, 33);
    assert.equal(buildRateOptions(MID_BURN, 2, true).length, 376);
    assert.equal(buildRateOptions(MID_BURN, 3, true).length, 1762);
  });

  it("禁止限速时分支数显著变少", () => {
    clearRateLatticeCache();
    assert.equal(buildRateOptions(MID_BURN, 1, false).length, 16);
    assert.equal(buildRateOptions(MID_BURN, 2, false).length, 119);
    assert.equal(buildRateOptions(MID_BURN, 3, false).length, 476);
  });

  it("短燃烧时长燃料的满速更高", () => {
    clearRateLatticeCache();
    const ore = buildRateOptions(8, 1, true);
    assert.equal(ore.length, 47);
    assert.equal(ore[ore.length - 1].ratePerMin, 7.5);
  });
});

describe("buildRateOptions：地区规则真的生效", () => {
  it("允许限速时存在 4/3 个/分（准入口 12 分 + D=9）", () => {
    const options = buildRateOptions(MID_BURN, 1, true);
    const found = options.find((o) => o.numerator === 4 && o.denominator === 3);
    assert.ok(found, "应当存在 4/3");
    assert.equal(found.parts.length, 1);
    assert.equal(found.parts[0].limiterPerMin, 12);
    assert.equal(found.parts[0].splitDenominator, 22.5);
  });

  it("禁止限速时不存在 4/3", () => {
    const options = buildRateOptions(MID_BURN, 1, false);
    assert.equal(
      options.some((o) => o.numerator === 4 && o.denominator === 3),
      false,
    );
  });

  it("禁止限速时每个分支都无限速", () => {
    const options = buildRateOptions(MID_BURN, 1, false);
    for (const option of options) {
      for (const part of option.parts) {
        assert.equal(part.limiterPerMin, null);
      }
    }
  });
});

describe("buildRateOptions：集合性质", () => {
  it("严格升序且无重复分数", () => {
    const options = buildRateOptions(MID_BURN, 2, true);
    const seen = new Set<string>();
    let previous = -Infinity;
    for (const option of options) {
      const value = fractionOf(option);
      assert.ok(value > previous, `${value} 未严格大于 ${previous}`);
      previous = value;
      const key = `${option.numerator}/${option.denominator}`;
      assert.equal(seen.has(key), false, `重复分数 ${key}`);
      seen.add(key);
    }
  });

  it("每项的拆分速率之和等于该项速率（精确分数）", () => {
    const options = buildRateOptions(MID_BURN, 3, true);
    for (const option of options) {
      let sum = { numerator: 0, denominator: 1 };
      for (const part of option.parts) {
        const numerator =
          sum.numerator * part.rateDenominator +
          part.rateNumerator * sum.denominator;
        const denominator = sum.denominator * part.rateDenominator;
        sum = reduceFraction(numerator, denominator);
      }
      assert.equal(
        sum.numerator,
        option.numerator,
        `分子不符 ${option.ratePerMin}`,
      );
      assert.equal(
        sum.denominator,
        option.denominator,
        `分母不符 ${option.ratePerMin}`,
      );
    }
  });

  it("速率不超过满速乘以支路上限", () => {
    for (const lanes of [1, 2, 3]) {
      for (const option of buildRateOptions(MID_BURN, lanes, true)) {
        assert.ok(option.ratePerMin <= 1.5 * lanes + 1e-9);
      }
    }
  });

  it("满速项没有分母（常驻带）", () => {
    const options = buildRateOptions(MID_BURN, 1, true);
    const top = options[options.length - 1];
    assert.ok(top);
    assert.equal(top.ratePerMin, 1.5);
    assert.equal(top.parts[0].splitDenominator, null);
  });

  it("缓存命中返回同一引用", () => {
    clearRateLatticeCache();
    const first = buildRateOptions(MID_BURN, 1, true);
    const second = buildRateOptions(MID_BURN, 1, true);
    assert.equal(first, second);
  });
});
