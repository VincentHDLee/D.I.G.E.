/**
 * 比例供能分享码单测。
 *   pnpm exec tsx --test src/utils/shareRatio.test.ts
 *
 * 约定（策略 A）：布局变更即硬切换，解不出来的码一律返回 null，
 * 绝不放行"看起来能解但数值荒唐"的结果。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_PARAMS } from "./defaultParams";
import {
  buildShareUrl,
  decodeShareParams,
  encodeShareParams,
  type ShareParams,
} from "./shareParams";

const baseRatio: ShareParams = {
  ...DEFAULT_PARAMS,
  ratioConfig: {
    parts: [
      { fuelId: "wulingMid", share: 1 },
      { fuelId: "wulingHigh", share: 1 },
    ],
    tolerancePct: 10,
    crossRegion: false,
  },
};

describe("比例供能分享码：往返保真", () => {
  it("2 种电池的份额、容差、跨区开关都能还原", () => {
    const token = encodeShareParams(baseRatio);
    assert.ok(token, "编码应当成功");
    const restored = decodeShareParams(token);
    assert.ok(restored?.ratioConfig, "解码应当带回 ratioConfig");
    assert.deepEqual(restored.ratioConfig.parts, [
      { fuelId: "wulingMid", share: 1 },
      { fuelId: "wulingHigh", share: 1 },
    ]);
    assert.equal(restored.ratioConfig.tolerancePct, 10);
    assert.equal(restored.ratioConfig.crossRegion, false);
  });

  it("3 种电池与 1:2:3 份额往返一致", () => {
    const params: ShareParams = {
      ...DEFAULT_PARAMS,
      ratioConfig: {
        parts: [
          { fuelId: "valleyHigh", share: 1 },
          { fuelId: "wulingMid", share: 2 },
          { fuelId: "wulingHigh", share: 3 },
        ],
        tolerancePct: 20,
        crossRegion: true,
      },
    };
    const restored = decodeShareParams(encodeShareParams(params) ?? "");
    assert.ok(restored?.ratioConfig);
    assert.deepEqual(restored.ratioConfig.parts, [
      { fuelId: "valleyHigh", share: 1 },
      { fuelId: "wulingMid", share: 2 },
      { fuelId: "wulingHigh", share: 3 },
    ]);
    assert.equal(restored.ratioConfig.tolerancePct, 20);
    assert.equal(restored.ratioConfig.crossRegion, true);
  });

  it("非比例码不带 ratioConfig，且照常解码", () => {
    const plain: ShareParams = { ...DEFAULT_PARAMS };
    const restored = decodeShareParams(encodeShareParams(plain) ?? "");
    assert.ok(restored, "普通码仍应可解码");
    assert.equal(restored.ratioConfig, undefined);
  });

  it("分享 URL 内嵌同一枚码，可从中解回比例", () => {
    const url = buildShareUrl(baseRatio);
    assert.ok(url);
    const token = new URL(url).searchParams.get("p") ?? "";
    const restored = decodeShareParams(token);
    assert.ok(restored?.ratioConfig);
    assert.equal(restored.ratioConfig.parts.length, 2);
  });
});

describe("比例供能分享码：非法输入明确失败", () => {
  it("只有 1 种电池时拒绝编码", () => {
    const params: ShareParams = {
      ...DEFAULT_PARAMS,
      ratioConfig: {
        parts: [{ fuelId: "wulingMid", share: 1 }],
        tolerancePct: 10,
        crossRegion: false,
      },
    };
    assert.equal(encodeShareParams(params), null);
  });

  it("份额为 0 或超过 15 时拒绝编码", () => {
    for (const share of [0, 16]) {
      const params: ShareParams = {
        ...DEFAULT_PARAMS,
        ratioConfig: {
          parts: [
            { fuelId: "wulingMid", share: 1 },
            { fuelId: "wulingHigh", share },
          ],
          tolerancePct: 10,
          crossRegion: false,
        },
      };
      assert.equal(encodeShareParams(params), null, `share=${share}`);
    }
  });

  it("未知燃料拒绝编码", () => {
    const params: ShareParams = {
      ...DEFAULT_PARAMS,
      ratioConfig: {
        parts: [
          { fuelId: "wulingMid", share: 1 },
          { fuelId: "notAFuel", share: 1 },
        ],
        tolerancePct: 10,
        crossRegion: false,
      },
    };
    assert.equal(encodeShareParams(params), null);
  });

  it("垃圾字符串解码返回 null 而不是抛错", () => {
    assert.equal(decodeShareParams(""), null);
    assert.equal(decodeShareParams("!!!!"), null);
    assert.equal(decodeShareParams(null), null);
  });
});
