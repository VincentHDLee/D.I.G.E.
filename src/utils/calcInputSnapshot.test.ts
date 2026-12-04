import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calcInputKey,
  sameCalcInput,
  takeCalcInput,
} from "./calcInputSnapshot";

/**
 * 「参数已修改」的判据。
 *
 * 这层判据替代了旧的手工脏标记，所以必须把「什么算同一个输入」钉死：
 * 键顺序不算变化、数组顺序算变化、undefined 字段不算变化、快照必须与来源解耦。
 */
const params = (overrides: Record<string, unknown> = {}) => ({
  targetPower: 9000,
  maxWaste: 1000,
  oscPools: [
    { id: "pool_1", fuelId: "wulingMid", enabled: true, maxPerMin: 1.5 },
  ],
  ...overrides,
});

describe("计算输入快照", () => {
  it("同一份输入判定相等", () => {
    assert.equal(
      sameCalcInput(takeCalcInput(params()), takeCalcInput(params())),
      true,
    );
  });

  it("键顺序不同不算变化", () => {
    assert.equal(
      sameCalcInput(
        takeCalcInput({ a: 1, b: 2 }),
        takeCalcInput({ b: 2, a: 1 }),
      ),
      true,
    );
  });

  it("功率 / 池速率 / 浪费窗口变化都算变化", () => {
    const base = takeCalcInput(params());
    assert.equal(
      sameCalcInput(base, takeCalcInput(params({ targetPower: 9100 }))),
      false,
    );
    assert.equal(
      sameCalcInput(
        base,
        takeCalcInput(
          params({
            oscPools: [
              {
                id: "pool_1",
                fuelId: "wulingMid",
                enabled: true,
                maxPerMin: 1.6,
              },
            ],
          }),
        ),
      ),
      false,
    );
    assert.equal(
      sameCalcInput(base, takeCalcInput(params({ maxWaste: 2400 }))),
      false,
    );
  });

  it("数组顺序算变化", () => {
    const left = takeCalcInput({ list: [1, 2, 3] });
    const right = takeCalcInput({ list: [3, 2, 1] });
    assert.equal(sameCalcInput(left, right), false);
  });

  it("undefined 字段不算变化（序列化会丢掉它）", () => {
    assert.equal(
      sameCalcInput(
        takeCalcInput({ targetPower: 9000, note: undefined }),
        takeCalcInput({ targetPower: 9000 }),
      ),
      true,
    );
  });

  it("快照与来源对象解耦：改动原对象不影响判定", () => {
    const live = params();
    const snapshot = takeCalcInput(live);
    live.targetPower = 12000;
    (live.oscPools as Array<{ maxPerMin: number }>)[0].maxPerMin = 3;
    assert.equal(sameCalcInput(snapshot, takeCalcInput(params())), true);
  });

  it("没有快照时永远不算脏（首次进入不提示）", () => {
    assert.equal(sameCalcInput(null, takeCalcInput(params())), false);
    assert.equal(sameCalcInput(null, null), true);
  });

  it("指纹：同一组输入稳定，参数变化就变", () => {
    const base = calcInputKey(params());
    assert.equal(calcInputKey(params()), base);
    assert.equal(calcInputKey({ b: 2, a: 1 }), calcInputKey({ a: 1, b: 2 }));
    assert.notEqual(calcInputKey(params({ targetPower: 9100 })), base);
  });
});
