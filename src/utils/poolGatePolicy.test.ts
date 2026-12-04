/**
 * 池准入口判定单测。
 *   pnpm exec tsx --test src/utils/poolGatePolicy.test.ts
 *
 * 这一层是"三处调用方共用同一份判定"的保证：
 * 求解、预检、侧栏预览若各写一份，就会出现"求解用了准入口、预检按无限速算"
 * 的口径分裂，方案会被误判为未仿真而整批移除。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolvePoolGateAllowed } from "./poolGatePolicy";

const wulingHigh = { fuelId: "wulingHigh" };
const valleyHigh = { fuelId: "valleyHigh" };

describe("resolvePoolGateAllowed：优先级", () => {
  it("池级 allowGate=false 最高优先，压过地区与全局开关", () => {
    assert.equal(
      resolvePoolGateAllowed(
        { ...wulingHigh, allowGate: false },
        { factoryRegion: "wuling", excludeItemGateLimiter: false },
      ),
      false,
    );
  });

  it("全局排除开关压过地区规则", () => {
    assert.equal(
      resolvePoolGateAllowed(wulingHigh, {
        factoryRegion: "wuling",
        excludeItemGateLimiter: true,
      }),
      false,
    );
  });

  it("allowGate=true 不能压过全局开关", () => {
    assert.equal(
      resolvePoolGateAllowed(
        { ...wulingHigh, allowGate: true },
        { factoryRegion: "wuling", excludeItemGateLimiter: true },
      ),
      false,
    );
  });
});

describe("resolvePoolGateAllowed：地区规则", () => {
  it("武陵 / 自由 / 未设置地区：一律允许", () => {
    for (const region of ["wuling", "free", null, undefined]) {
      assert.equal(
        resolvePoolGateAllowed(wulingHigh, {
          factoryRegion: region,
          excludeItemGateLimiter: false,
        }),
        true,
        `region=${region}`,
      );
    }
  });

  it("谷地：武陵电池禁止，谷地电池允许", () => {
    const ctx = { factoryRegion: "valley", excludeItemGateLimiter: false };
    assert.equal(resolvePoolGateAllowed(wulingHigh, ctx), false);
    assert.equal(resolvePoolGateAllowed(valleyHigh, ctx), true);
  });

  it("三类武陵电池都被地区规则覆盖", () => {
    const ctx = { factoryRegion: "valley", excludeItemGateLimiter: false };
    for (const fuelId of ["wulingLow", "wulingMid", "wulingHigh"]) {
      assert.equal(
        resolvePoolGateAllowed({ fuelId }, ctx),
        false,
        `${fuelId} 应被禁止`,
      );
    }
  });

  it("空配置返回 false", () => {
    assert.equal(resolvePoolGateAllowed(null, {}), false);
    assert.equal(resolvePoolGateAllowed(undefined, {}), false);
  });
});
