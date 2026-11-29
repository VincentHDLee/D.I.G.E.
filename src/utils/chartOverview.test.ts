import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  OVERVIEW_SAMPLES_PER_SERIES,
  type OverviewSource,
  selectOverviewIndices,
} from "./chartOverview";

const indicesFor = (source: OverviewSource, budget?: number) =>
  selectOverviewIndices(source, budget);

describe("概览选点", () => {
  it("长窗口明显减少节点，但不丢实际最低电量和最高功率", () => {
    const length = 720;
    const source: OverviewSource = {
      xValues: Array.from({ length }, (_, i) => i),
      batteryPercent: Array.from(
        { length },
        (_, i) => 80 + 15 * Math.sin(i / 13) + 4 * Math.sin(i / 2.1),
      ),
      power: Array.from(
        { length },
        (_, i) => 6500 + 250 * Math.sin(i / 83) + 55 * Math.sin(i * 1.27),
      ),
      burn: [new Array(length).fill(0)],
    };
    const lowIndex = 173;
    const peakIndex = 207;
    source.batteryPercent[lowIndex] = 6;
    source.power = (source.power as number[]).map((value, i) =>
      i === peakIndex ? 9800 : value,
    );
    const result = indicesFor(source);

    assert.ok(result.length <= OVERVIEW_SAMPLES_PER_SERIES * 2 + 3);
    assert.ok(result.length < length / 3);
    assert.deepEqual(result[0], 0);
    assert.deepEqual(result.at(-1), length - 1);
    assert.ok(result.includes(lowIndex));
    assert.ok(result.includes(peakIndex));
    assert.equal(new Set(result).size, result.length);
    assert.ok(result.every((value, i) => i === 0 || value > result[i - 1]));
  });

  it("保护燃烧与池功率跳变两侧，而不是仅保留平均点", () => {
    const length = 200;
    const burn = new Array(length).fill(0);
    const pool = new Array(length).fill(0);
    for (let i = 126; i <= 129; i += 1) burn[i] = 1;
    for (let i = 140; i <= 143; i += 1) pool[i] = 6400;
    const result = indicesFor({
      xValues: Array.from({ length }, (_, i) => i),
      batteryPercent: new Array(length).fill(80),
      power: new Array(length).fill(3000),
      burn: [burn],
      pool,
    });
    for (const index of [125, 126, 129, 130, 139, 140, 143, 144]) {
      assert.ok(result.includes(index), `跳变两侧缺少 ${index}`);
    }
  });

  it("短点集如实返回，不产生额外采样", () => {
    const source: OverviewSource = {
      xValues: [0, 1, 2],
      batteryPercent: [80, 80, 80],
      power: [5000, 5000, 5000],
      burn: [[1, 1, 1]],
    };
    assert.deepEqual(indicesFor(source), [0, 1, 2]);
    assert.deepEqual(
      indicesFor({ xValues: [], batteryPercent: [], power: [], burn: [] }),
      [],
    );
  });

  it("输入数组保持只读，不修改原数据", () => {
    const source: OverviewSource = {
      xValues: [0, 1, 2, 3, 4],
      batteryPercent: [90, 60, 80, 10, 50],
      power: [100, null, 250, 80, null],
      burn: [[1, 0, 0, 1, 0]],
    };
    const before = structuredClone(source);
    // 短点集不继续抽稀；也必须不改写输入数组。
    assert.deepEqual(indicesFor(source, 4), [0, 1, 2, 3, 4]);
    assert.deepEqual(source, before);
  });

  it("对日志实际长度不一致有明确保护，不能悄悄错位", () => {
    assert.throws(
      () =>
        indicesFor({
          xValues: [0, 1, 2],
          batteryPercent: [80, 80],
          power: [1, 2, 3],
        }),
      /inconsistent log lengths/,
    );
  });
});
