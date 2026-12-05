/**
 * 分支描述的拼装规则。
 *
 * 这段文案以前由求解侧硬编码中文，德语界面下照样显示中文；现在按当前语言现算。
 * 这里只用一张假词典，断言的是**结构**（几段、顺序、数字、/5 档位），不是具体译文。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type BranchTranslate,
  describeBranch,
  limiterRatioLabel,
} from "./branchDescription";

/** 假词典：把 key 与插值原样带出来，便于断言顺序与取值 */
const t: BranchTranslate = (key, vars) => {
  if (!vars) return key;
  const extra = Object.entries(vars)
    .map(([k, v]) => `${k}=${v}`)
    .join(",");
  return `${key}(${extra})`;
};

describe("limiterRatioLabel：限速换算成 k/5 档位", () => {
  it("6/分 → 1/5，12/分 → 2/5，30/分 → 5/5", () => {
    assert.equal(limiterRatioLabel(6), "1/5");
    assert.equal(limiterRatioLabel(12), "2/5");
    assert.equal(limiterRatioLabel(30), "5/5");
  });

  it("非整数档保留小数原值", () => {
    assert.equal(limiterRatioLabel(9), "1.5/5");
  });

  it("0 与非法值返回 null", () => {
    assert.equal(limiterRatioLabel(0), null);
    assert.equal(limiterRatioLabel(-6), null);
    assert.equal(limiterRatioLabel(Number.NaN), null);
  });
});

describe("describeBranch：页面与导出图共用的一句话", () => {
  it("有限速 + 两种分流器：限速段在前，先二分后三分", () => {
    const text = describeBranch(
      {
        requiresLimiter: true,
        limiterSpeed: 12,
        splitterCount: { split2: 2, split3: 1, total: 3 },
      },
      t,
    );
    assert.equal(
      text,
      "branchDescLimiter(speed=12,ratio=2/5) + branchDescSplit2(count=2) + branchDescSplit3(count=1)",
    );
  });

  it("无限速只有分流器：不出现限速段", () => {
    const text = describeBranch(
      { splitterCount: { split2: 0, split3: 2, total: 2 } },
      t,
    );
    assert.equal(text, "branchDescSplit3(count=2)");
  });

  it("requiresLimiter 为真但 limiterSpeed 缺失：不出现限速段", () => {
    const text = describeBranch(
      {
        requiresLimiter: true,
        limiterSpeed: null,
        splitterCount: { split2: 1, split3: 0, total: 1 },
      },
      t,
    );
    assert.equal(text, "branchDescSplit2(count=1)");
  });

  it("requiresLimiter 为假即使有 limiterSpeed 也不写限速段", () => {
    const text = describeBranch({ limiterSpeed: 12 }, t);
    assert.equal(text, "branchDescDirect");
  });

  it("什么都没有时回落到「直通」", () => {
    assert.equal(describeBranch({}, t), "branchDescDirect");
    assert.equal(
      describeBranch({ splitterCount: { split2: 0, split3: 0, total: 0 } }, t),
      "branchDescDirect",
    );
  });

  it("负数或非数值的分流器数按 0 处理", () => {
    const text = describeBranch(
      { splitterCount: { split2: -3, split3: Number.NaN, total: 0 } },
      t,
    );
    assert.equal(text, "branchDescDirect");
  });
});
