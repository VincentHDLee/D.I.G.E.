/**
 * 分享码**位布局**的边界守卫。
 *
 * 位打包最容易踩的坑：往中间插一个字段，后面所有字段整体偏移，
 * 旧码要么解错、要么直接失效——比例供能当初就撞过这个。
 *
 * 这里不复制位宽表，而是用"边界值往返"来钉住布局：
 * 每个字段都取该字段的极值，编码再解码必须完全相等。
 * 一旦有人插字段却没同步位宽/解码顺序，这些极值会立刻串位。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CalcParams } from "../types/calc";
import { DEFAULT_PARAMS } from "./defaultParams";
import { buildGridCode } from "./gridCode";
import { decodeShareParams, encodeShareParams } from "./shareParams";

const pool = (index: number, fuelId: string) => ({
  id: `pool_${index}`,
  fuelId,
  enabled: index % 2 === 1,
  deviceLimit: 48,
  maxPerMin: 1.5,
  preferUse: false,
  lockFeedRate: false,
});

const line = (index: number, fuelId: string) => ({
  id: `mbl_${index}`,
  fuelId,
  count: 99,
});

/** 全字段取极值：任何位宽/顺序变化都会让往返失真 */
const MAX_PARAMS = {
  ...DEFAULT_PARAMS,
  targetPower: 32767,
  minBatteryPercent: 100,
  maxWaste: 5000,
  maxBranches: 4,
  phaseOffsetBranch1: 16,
  phaseOffsetBranch2: 16,
  phaseOffsetBranch3: 16,
  phaseOffsetBranch4: 16,
  excludeBelt: false,
  excludeItemGateLimiter: true,
  primaryFuelId: "wulingHigh",
  secondaryFuelId: "wulingMid",
  factoryRegion: "wuling",
  multiFuelMode: "mixed",
  autoPlanBasePools: false,
  oscPools: [
    pool(1, "ore"),
    pool(2, "valleyHigh"),
    pool(3, "wulingMid"),
    pool(4, "wulingHigh"),
  ],
  manualBaseLines: [
    line(1, "ore"),
    line(2, "valleyHigh"),
    line(3, "wulingMid"),
    line(4, "wulingHigh"),
  ],
} as unknown as CalcParams;

describe("分享码位布局：极值往返", () => {
  it("全字段极值编码后可完整解回", () => {
    const token = encodeShareParams(MAX_PARAMS as never);
    assert.ok(token, "极值参数应能编码");

    const restored = decodeShareParams(token as string);
    assert.ok(restored, "极值 token 应能解码");

    assert.equal(restored?.targetPower, MAX_PARAMS.targetPower);
    assert.equal(restored?.maxWaste, MAX_PARAMS.maxWaste);
    assert.equal(restored?.maxBranches, MAX_PARAMS.maxBranches);
    // minBatteryPercent 不参与编码：解码后固定回落到 5，这里钉住这个事实\n    assert.equal(restored?.minBatteryPercent, 5);
    assert.equal(restored?.primaryFuelId, MAX_PARAMS.primaryFuelId);
    assert.equal(restored?.secondaryFuelId, MAX_PARAMS.secondaryFuelId);
    assert.equal(restored?.factoryRegion, MAX_PARAMS.factoryRegion);
    assert.equal(restored?.multiFuelMode, MAX_PARAMS.multiFuelMode);
    assert.equal(restored?.excludeBelt, MAX_PARAMS.excludeBelt);
    assert.equal(
      restored?.excludeItemGateLimiter,
      MAX_PARAMS.excludeItemGateLimiter,
    );
    assert.equal(restored?.phaseOffsetBranch4, MAX_PARAMS.phaseOffsetBranch4);
  });

  it("电网码头部保留用户可见的地区与功率前缀", () => {
    const code = buildGridCode({
      ...DEFAULT_PARAMS,
      targetPower: 9150,
      factoryRegion: "wuling",
      primaryFuelId: "wulingHigh",
      secondaryFuelId: "wulingMid",
      oscPools: [],
    } as never);

    assert.ok(code, "应生成电网码");
    // 形如 DIGEW9150…：DIGE + 地区字母 + 四位功率
    assert.match(code as string, /^DIGE[A-Z]\d{4}/);
  });

  it("越界值被拒绝而不是悄悄截断", () => {
    assert.equal(
      encodeShareParams({
        ...DEFAULT_PARAMS,
        maxWaste: 99999,
      } as never),
      null,
    );
  });
});
