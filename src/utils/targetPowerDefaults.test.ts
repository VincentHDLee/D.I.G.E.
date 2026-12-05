/**
 * 目标发电量的随机规则与「是否设过」的判定。
 *
 * 这块直接决定"新用户打开看到什么数字"，出错不会被界面暴露，因此全部用注入随机源的纯函数覆盖。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  RANDOM_TARGET_POWER_RULES,
  randomTargetPowerForRegion,
  resolveRegionChangeTargetPower,
  resolveStartupTargetPower,
} from "./targetPowerDefaults";

/** 造一个确定性随机源：先给 (u1, u2)，之后重复最后一组 */
function seeded(values: number[]): () => number {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)];
}

describe("randomTargetPowerForRegion：随机瓦数", () => {
  it("正态取中点时落在区间中点并对齐到 5", () => {
    // u1=0.5、u2=0.25 → cos(π/2)=0 → normal=0，正好取中点
    assert.equal(
      randomTargetPowerForRegion("valley", seeded([0.5, 0.25])),
      5000,
    );
    assert.equal(
      randomTargetPowerForRegion("wuling", seeded([0.5, 0.25])),
      10000,
    );
  });

  it("任何取值都落在地区区间内且是 5 的整数倍", () => {
    for (const region of ["valley", "wuling", "free"] as const) {
      const rule = RANDOM_TARGET_POWER_RULES[region];
      for (const sample of [0.001, 0.05, 0.3, 0.5, 0.7, 0.95, 0.999]) {
        const value = randomTargetPowerForRegion(region, seeded([sample]));
        assert.ok(
          value >= rule.min && value <= rule.max,
          `${region}: ${value} 应落在 [${rule.min}, ${rule.max}]`,
        );
        assert.equal(value % 5, 0, `${region}: ${value} 应是 5 的整数倍`);
      }
    }
  });

  it("极值输入不会抛错", () => {
    const value = randomTargetPowerForRegion("valley", seeded([0]));
    assert.ok(Number.isFinite(value));
    assert.equal(value % 5, 0);
  });
});

describe("resolveStartupTargetPower：启动时用哪个值", () => {
  it("没设过 → 按地区随机，哪怕存档里有旧值", () => {
    const value = resolveStartupTargetPower({
      region: "wuling",
      storedTargetPower: 5800,
      touched: false,
      rng: seeded([0.5, 0.25]),
    });
    assert.equal(value, 10000);
  });

  it("设过 → 原样使用保存的值", () => {
    const value = resolveStartupTargetPower({
      region: "wuling",
      storedTargetPower: 8055,
      touched: true,
    });
    assert.equal(value, 8055);
  });

  it("设过但没有可用值 → 退回随机，而不是给出 NaN", () => {
    const value = resolveStartupTargetPower({
      region: "valley",
      storedTargetPower: null,
      touched: true,
      rng: seeded([0.5, 0.25]),
    });
    assert.equal(value, 5000);
  });
});

describe("resolveRegionChangeTargetPower：切地区时怎么变", () => {
  it("没设过 → 按新地区重新随机", () => {
    const value = resolveRegionChangeTargetPower({
      nextRegion: "valley",
      touched: false,
      currentTargetPower: 10000,
      rng: seeded([0.5, 0.25]),
    });
    assert.equal(value, 5000);
  });

  it("设过 → 保持用户输入不变", () => {
    const value = resolveRegionChangeTargetPower({
      nextRegion: "valley",
      touched: true,
      currentTargetPower: 10250,
    });
    assert.equal(value, 10250);
  });
});
