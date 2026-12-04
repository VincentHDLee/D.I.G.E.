/**
 * 兜底编排单测。
 *   pnpm exec tsx --test src/utils/feedRatio/fallback.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { suggestFallbacks } from "./fallback";

describe("suggestFallbacks：按失败原因给方向", () => {
  it("比例窗口为空：先取格，再比例微调，最后才动需求", () => {
    const ids = suggestFallbacks({ failure: "ratio-window-empty" }).map(
      (s) => s.id,
    );
    assert.equal(ids[0], "F-01");
    assert.ok(ids.includes("F-05"));
    assert.ok(ids.indexOf("F-13") > ids.indexOf("F-05"));
    assert.equal(ids[ids.length - 1], "F-12");
  });

  it("纹波超标：先相位，再拆池", () => {
    const ids = suggestFallbacks({ failure: "aggregate-ripple" }).map(
      (s) => s.id,
    );
    assert.deepEqual(ids, ["F-02", "F-03", "F-05"]);
  });

  it("通道低于纹波下限：先换本地组合", () => {
    const ids = suggestFallbacks({ failure: "lane-below-floor" }).map(
      (s) => s.id,
    );
    assert.equal(ids[0], "F-09");
  });

  it("运力不足：先降目标，再谈跨区", () => {
    const ids = suggestFallbacks({ failure: "transfer-cap-exceeded" }).map(
      (s) => s.id,
    );
    assert.deepEqual(ids, ["F-13", "F-12"]);
  });

  it("供给不足：先换更省矿的本地燃料，再降目标，最后才跨区", () => {
    const ids = suggestFallbacks({ failure: "supply-exhausted" }).map(
      (s) => s.id,
    );
    // 高武与中武都是 40 矿/个，但高武功率是两倍，因此换组合比跨区更划算
    assert.deepEqual(ids, ["F-09", "F-13", "F-12"]);
  });

  it("输入非法时不给建议", () => {
    assert.equal(suggestFallbacks({ failure: "ratio-invalid" }).length, 0);
  });

  it("没有失败原因但存在相位依赖方案时，仍建议相位", () => {
    const ids = suggestFallbacks({ hasPhaseDependentPlan: true }).map(
      (s) => s.id,
    );
    assert.deepEqual(ids, ["F-02"]);
  });

  it("地区否决准入口时追加换组合建议", () => {
    const ids = suggestFallbacks({
      warnings: [{ code: "gate-region-blocked", fuelIds: ["wulingMid"] }],
    }).map((s) => s.id);
    assert.deepEqual(ids, ["F-09", "F-10"]);
  });

  it("F-11 不进入自动建议", () => {
    const all = [
      "ratio-window-empty",
      "lane-below-floor",
      "aggregate-ripple",
      "pool-slot-exceeded",
      "supply-exhausted",
      "transfer-cap-exceeded",
      "phase-unverified",
    ] as const;
    for (const failure of all) {
      const ids = suggestFallbacks({ failure }).map((s) => s.id);
      assert.equal(ids.includes("F-11"), false, `${failure} 不应建议 F-11`);
    }
  });

  it("每条建议都带 changesIntent 与 i18n key", () => {
    const suggestions = suggestFallbacks({ failure: "ratio-window-empty" });
    assert.ok(suggestions.length > 0);
    for (const s of suggestions) {
      assert.equal(typeof s.changesIntent, "boolean");
      assert.ok(s.messageKey.startsWith("feedFallback"));
    }
    // 只有构造层（F-01/F-02/F-03）不改变用户需求
    const intentFree = suggestions
      .filter((s) => !s.changesIntent)
      .map((s) => s.id);
    assert.deepEqual(intentFree, ["F-01"]);
  });
});
