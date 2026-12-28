import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FUEL_OPTIONS_DISPLAY } from "./constants";
import {
  denominatorsUpTo,
  deviceCostOfDenominator,
  matchDenominator,
  maxDenominatorForDeviceLimit,
  poolPowerForRate,
  singleBranchRange,
  uniformPowerLimit,
} from "./oscBudget";

describe("均匀单池供电上限", () => {
  for (const [rate, average, gap, limit] of [
    [0, 0, 0, 0],
    [0.5, 6400 / 3, 80, 1187.5],
    [0.75, 3200, 40, 2375],
    [1, 12800 / 3, 20, 12800 / 3],
    [1.25, 16000 / 3, 8, 16000 / 3],
    [1.5, 6400, 0, 6400],
    [2, 6400, 0, 6400],
  ]) {
    it(`${rate}/min`, () => {
      const result = uniformPowerLimit(high, rate, 95000);
      assert.equal(result.averageW, average);
      assert.equal(result.offSec, gap);
      assert.equal(result.effectiveW, limit);
    });
  }
  it("燃烧时长、实际吸附量和可用储电均生效", () => {
    const fuel = { ...mid, burnTime: 20 };
    assert.equal(uniformPowerLimit(fuel, 1, 20000).effectiveW, 500);
    const matched = poolPowerForRate(high, 0.5);
    assert.equal(matched.remainderActualPerMin, 30 / 64);
    assert.equal(
      uniformPowerLimit(high, matched.remainderActualPerMin, 95000).effectiveW,
      95000 / 88,
    );
  });
});

/**
 * 合法分母表与分母吸附。
 *
 * 为什么要这组用例：比例搜索 96% 的耗时原本花在「按 1..32768 逐个整数筛分母」，
 * 改成只遍历 2^a·3^b 之后速度提升一个数量级。这里锁两件事：
 * 1. 表里只有合法分母且升序；
 * 2. 吸附结果与"逐个整数暴力筛"的旧口径完全一致（只提速，不改结论）。
 */
const mid = requireFuel("wulingMid");
const high = requireFuel("wulingHigh");

function requireFuel(id: string) {
  const fuel = FUEL_OPTIONS_DISPLAY.find((item) => item.id === id);
  if (!fuel) throw new Error(`缺少燃料定义：${id}`);
  return fuel;
}

function isLattice(value: number): boolean {
  let rest = value;
  if (!Number.isInteger(rest) || rest <= 0) return false;
  while (rest % 2 === 0) rest /= 2;
  while (rest % 3 === 0) rest /= 3;
  return rest === 1;
}

/** 改动前的暴力实现，作为对照基准 */
function matchByBruteForce(
  fuel: typeof mid,
  watt: number,
  options: {
    deviceLimit?: number;
    gateAllowed?: boolean;
    mode?: "nearest" | "down";
  } = {},
) {
  const range = singleBranchRange(fuel, options);
  const costLimit = options.deviceLimit ?? 48;
  const limiters = options.gateAllowed ? [30, 6, 12, 18, 24] : [30];
  let best: {
    denominator: number;
    limiterPerMin: number;
    watt: number;
  } | null = null;
  for (const limiterPerMin of limiters) {
    for (let d = 1; d <= range.deviceMaxDenominator; d += 1) {
      if (!isLattice(d)) continue;
      const cost = deviceCostOfDenominator(d, limiterPerMin !== 30);
      if (!cost || cost.total > costLimit) continue;
      const w =
        limiterPerMin !== 30
          ? (fuel.power * fuel.burnTime * (limiterPerMin / d)) / 60
          : (fuel.power * fuel.burnTime * (30 / d)) / 60;
      if (w <= 0) continue;
      if (options.mode === "down" && w > watt + 1e-9) continue;
      const delta = w - watt;
      if (
        !best ||
        Math.abs(delta) < Math.abs(best.watt - watt) - 1e-9 ||
        (Math.abs(Math.abs(delta) - Math.abs(best.watt - watt)) <= 1e-9 &&
          w > best.watt)
      ) {
        best = { denominator: d, limiterPerMin, watt: w };
      }
    }
  }
  return best;
}

describe("合法分母表", () => {
  it("只含 2^a·3^b，升序，且不超过上限", () => {
    const list = denominatorsUpTo(32768);
    assert.ok(list.length > 0);
    for (let i = 0; i < list.length; i += 1) {
      assert.ok(isLattice(list[i]), `${list[i]} 不是合法分母`);
      assert.ok(list[i] <= 32768);
      if (i > 0) assert.ok(list[i] > list[i - 1], "必须严格升序");
    }
    // 32768 = 2^15 必须在内，且是最大的一项
    assert.equal(list[list.length - 1], 32768);
  });

  it("上限变小后只保留不超过它的项", () => {
    const list = denominatorsUpTo(100);
    assert.ok(list.every((d) => d <= 100));
    assert.ok(list.includes(1));
    assert.ok(list.includes(96)); // 2^5·3
    assert.ok(!list.includes(108)); // 2^2·3^3 > 100
  });

  it("非法上限返回空表", () => {
    assert.deepEqual(denominatorsUpTo(0), []);
    assert.deepEqual(denominatorsUpTo(-5), []);
  });
});

describe("分母吸附与暴力口径一致", () => {
  const cases: Array<{
    name: string;
    fuel: typeof mid;
    watt: number;
    options: Parameters<typeof matchDenominator>[2];
  }> = [
    { name: "中武 2666W 默认", fuel: mid, watt: 2666, options: {} },
    { name: "高武 5000W 默认", fuel: high, watt: 5000, options: {} },
    {
      name: "中武 2666W 开准入口",
      fuel: mid,
      watt: 2666,
      options: { gateAllowed: true },
    },
    {
      name: "高武 1200W 向下取档",
      fuel: high,
      watt: 1200,
      options: { mode: "down" },
    },
    {
      name: "中武 300W 低功率",
      fuel: mid,
      watt: 300,
      options: { gateAllowed: true, mode: "down" },
    },
  ];

  for (const testCase of cases) {
    it(`${testCase.name} 与暴力枚举结果相同`, () => {
      const fast = matchDenominator(
        testCase.fuel,
        testCase.watt,
        testCase.options,
      );
      const slow = matchByBruteForce(testCase.fuel, testCase.watt, {
        deviceLimit: testCase.options?.deviceLimit,
        gateAllowed: testCase.options?.gateAllowed,
        mode: testCase.options?.mode,
      });
      assert.deepEqual(
        fast
          ? { denominator: fast.denominator, limiterPerMin: fast.limiterPerMin }
          : null,
        slow
          ? { denominator: slow.denominator, limiterPerMin: slow.limiterPerMin }
          : null,
      );
    });
  }

  it("设备上限决定最大分母，且结果稳定可复用", () => {
    const first = maxDenominatorForDeviceLimit(48);
    const second = maxDenominatorForDeviceLimit(48);
    assert.equal(first, second);
    assert.ok(isLattice(first));
    // 空间换时间的前提：32768 以内只有 84 个合法分母
    assert.equal(denominatorsUpTo(first).length, 84);
  });
});

it("普通单支设备边界与最低可匹配档一致", () => {
  for (const [deviceLimit, denominator] of [
    [18, 32],
    [48, 32768],
  ] as const) {
    const watt = 128000 / denominator;
    const range = singleBranchRange(high, { deviceLimit });
    assert.equal(range.minWatt, watt);
    assert.equal(range.minDenominator, denominator);
    assert.equal(range.minDeviceCost, deviceLimit);
    const options = { deviceLimit, mode: "down" as const };
    assert.equal(
      matchDenominator(high, watt, options)?.denominator,
      denominator,
    );
    assert.equal(matchDenominator(high, watt - 0.01, options), null);
  }
});
