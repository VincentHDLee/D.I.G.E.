/**
 * 发电方式切换与自动保存的判定。
 *
 * 这两条规则以前埋在 hook 的 if/else 里，出错时表现为
 * 「看到的是按旧参数算的方案」或「刚切过去的参数被写坏」——都是界面上看不出来的问题。
 * 抽成纯函数后可以直接断言三种结局。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CalcParams } from "../types/calc";
import { takeCalcInput } from "./calcInputSnapshot";
import { DEFAULT_PARAMS } from "./defaultParams";
import {
  decideAutosave,
  decideModeSwitch,
  resolveInitialFeedMode,
  shareNeedsCustomMode,
} from "./feedModeDecision";

const inputOf = (targetPower: number) =>
  takeCalcInput({ targetPower } as unknown as CalcParams);

describe("decideModeSwitch：切模式该不该复用旧结果", () => {
  it("没有缓存 → 需要补算", () => {
    assert.equal(decideModeSwitch(undefined, inputOf(8000)), "empty");
    assert.equal(decideModeSwitch(null, inputOf(8000)), "empty");
  });

  it("缓存存在但没记录输入 → 不能判定等价，按未算过处理", () => {
    assert.equal(decideModeSwitch({ input: null }, inputOf(8000)), "empty");
  });

  it("缓存输入与当前输入一致 → 直接还原", () => {
    assert.equal(
      decideModeSwitch({ input: inputOf(8000) }, inputOf(8000)),
      "restore",
    );
  });

  it("缓存输入与当前输入不同 → 判定为过期，提示而不是闷声重算", () => {
    assert.equal(
      decideModeSwitch({ input: inputOf(8000) }, inputOf(9100)),
      "stale",
    );
  });

  it("键顺序变化不算输入变化", () => {
    const a = takeCalcInput({
      targetPower: 8000,
      maxWaste: 500,
    } as unknown as CalcParams);
    const b = takeCalcInput({
      maxWaste: 500,
      targetPower: 8000,
    } as unknown as CalcParams);
    assert.equal(decideModeSwitch({ input: a }, b), "restore");
  });
});

describe("resolveInitialFeedMode：本地存储里的旧值", () => {
  it("显式高级设置才覆盖分享会话的模式，停用池和零台数草稿保持原模式", () => {
    const pool = {
      id: "pool",
      fuelId: "wulingMid",
      deviceLimit: 48,
      maxPerMin: 1.5,
    };
    for (const key of [
      "phaseOffsetBranch1",
      "phaseOffsetBranch2",
      "phaseOffsetBranch3",
      "phaseOffsetBranch4",
    ]) {
      assert.equal(shareNeedsCustomMode({ ...DEFAULT_PARAMS, [key]: 1 }), true);
    }
    assert.equal(
      shareNeedsCustomMode({ ...DEFAULT_PARAMS, oscPools: [pool] }),
      true,
    );
    assert.equal(
      shareNeedsCustomMode({
        ...DEFAULT_PARAMS,
        oscPools: [{ ...pool, enabled: false }],
        manualBaseLines: [{ id: "m1", fuelId: "wulingMid", count: 0 }],
      }),
      false,
    );
  });

  it("custom 还原为自定义", () => {
    assert.equal(resolveInitialFeedMode("custom"), "custom");
  });

  it("binary 还原为二进制稳流", () => {
    assert.equal(resolveInitialFeedMode("binary"), "binary");
  });

  it("比例模式已移除，回落到震荡发电", () => {
    assert.equal(resolveInitialFeedMode("ratio"), "oscillate");
  });

  it("空值与垃圾值回落到震荡发电", () => {
    assert.equal(resolveInitialFeedMode(null), "oscillate");
    assert.equal(resolveInitialFeedMode(""), "oscillate");
    assert.equal(resolveInitialFeedMode("nonsense"), "oscillate");
  });
});

describe("decideAutosave：这次要不要写存档", () => {
  it("URL 会话整体不写", () => {
    assert.equal(
      decideAutosave({ isUrlSession: true, pendingSkip: false }),
      "disabled",
    );
    assert.equal(
      decideAutosave({ isUrlSession: true, pendingSkip: true }),
      "disabled",
    );
  });

  it("刚载入过存档 → 跳过一次", () => {
    assert.equal(
      decideAutosave({ isUrlSession: false, pendingSkip: true }),
      "skip-once",
    );
  });

  it("普通编辑 → 写入", () => {
    assert.equal(
      decideAutosave({ isUrlSession: false, pendingSkip: false }),
      "write",
    );
  });
});
