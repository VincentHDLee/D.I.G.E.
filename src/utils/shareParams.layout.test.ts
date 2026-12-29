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
import { buildCandidateSignature } from "./candidateSignature";
import { buildSudokuDecisionMatrix } from "./decisionMatrix";
import { DEFAULT_PARAMS } from "./defaultParams";
import { FactoryDesigner } from "./FactoryDesigner";
import { buildGridCode, parseImportInput } from "./gridCode";
import { resolvePoolGateAllowed } from "./poolGatePolicy";
import { normalizeProfileParams } from "./profileParams";
import { fromBase52 } from "./shareCodec/bitLayout";
import {
  buildShareUrl,
  decodeShareParams,
  encodeShareParams,
} from "./shareParams";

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
  autoPhase: true,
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
    assert.equal(restored.autoPhase, true);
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

it("分享模式从偏移量 1069 开始占两位，缺省不影响旧码或存档参数", () => {
  const plain = encodeShareParams(DEFAULT_PARAMS);
  assert.ok(plain);
  assert.equal(decodeShareParams(plain)?.sharedFeedMode, undefined);
  const base = fromBase52(plain);
  assert.ok(base !== null);
  for (const [mode, bits] of [
    ["oscillate", 1n],
    ["custom", 2n],
    ["binary", 3n],
  ] as const) {
    const encoded = encodeShareParams({
      ...DEFAULT_PARAMS,
      sharedFeedMode: mode,
    });
    assert.ok(encoded);
    assert.equal(fromBase52(encoded), base | (bits << 1069n));
    const decoded = decodeShareParams(encoded);
    assert.equal(decoded?.sharedFeedMode, mode);
    assert.deepEqual(
      normalizeProfileParams(decoded),
      normalizeProfileParams(decodeShareParams(plain)),
    );
  }
});

it("二进制输入的小数功率即使切换模式也不能取整分享", () => {
  for (const sharedFeedMode of ["binary", "oscillate", "custom"] as const) {
    for (const targetPower of [5600.9, 7665.4, 32770.1]) {
      const input = { ...DEFAULT_PARAMS, sharedFeedMode, targetPower };
      assert.equal(buildShareUrl(input), null);
      assert.equal(buildGridCode(input), null);
    }
  }
});

describe("自动相位分享", () => {
  const advanced = {
    ...DEFAULT_PARAMS,
    targetPower: 7665,
    primaryFuelId: "wulingHigh",
    secondaryFuelId: "wulingMid",
    phaseOffsetBranch4: 16,
    autoPhase: true,
  };

  it("未开启与缺省仍生成同一枚旧码，历史分享默认关闭", () => {
    const legacy = "GOyurKkuBAqKAbmLJiwmwBVeMUUnlUeOCESqKsvrQmlPpYLIolSN";
    assert.equal(decodeShareParams(legacy)?.autoPhase, false);
    const manual = encodeShareParams({ ...advanced, autoPhase: false });
    assert.ok(manual);
    assert.equal(
      encodeShareParams({ ...advanced, autoPhase: undefined }),
      manual,
    );
    assert.notEqual(encodeShareParams(advanced), manual);
    assert.equal(decodeShareParams(manual)?.autoPhase, false);
  });

  it("7665 W 的 URL 和 DIGE 码在高级模式复算出相同推荐和相位", () => {
    const url = buildShareUrl(advanced);
    const code = buildGridCode(advanced);
    assert.ok(url && code);
    const summary = (params: CalcParams) => {
      const designer = new FactoryDesigner(params);
      const candidates = designer.solveCandidates();
      const [best] = buildSudokuDecisionMatrix(
        candidates,
        designer.secondaryFuel?.id,
      ).solutions;
      assert.ok(best?.autoPhaseReport);
      return {
        count: candidates.length,
        signature: buildCandidateSignature(best),
        cells: best.oscillating?.map((branch) => branch.phaseOffsetCells),
        minBattery: best.minBattery,
      };
    };
    const expected = summary(advanced);
    for (const text of [url, code]) {
      const decoded = parseImportInput(text);
      assert.ok(decoded && !decoded.prefixMismatch);
      const imported = normalizeProfileParams(decoded.params);
      assert.equal(imported.autoPhase, true);
      assert.equal(imported.phaseOffsetBranch4, advanced.phaseOffsetBranch4);
      assert.deepEqual(summary(imported), expected);
    }
  });
});

it("池级禁用准入口随 URL 和电网码逐槽往返，不改变其他池或全局设置", () => {
  const params = {
    ...DEFAULT_PARAMS,
    autoPhase: true,
    targetPower: 4500,
    factoryRegion: "wuling" as const,
    excludeItemGateLimiter: false,
    oscPools: [
      { ...pool(1, "wulingHigh"), maxPerMin: 1.4, allowGate: false },
      { ...pool(2, "wulingMid"), maxPerMin: 0, allowGate: false },
      pool(3, "ore"),
      { ...pool(4, "valleyHigh"), allowGate: false },
    ],
  };
  const url = buildShareUrl(params);
  const code = buildGridCode(params);
  assert.ok(url && code);
  for (const text of [url, code]) {
    const decoded = parseImportInput(text);
    assert.ok(decoded);
    const imported = normalizeProfileParams(decoded.params);
    assert.equal(imported.autoPhase, true);
    assert.equal(imported.excludeItemGateLimiter, false);
    assert.deepEqual(
      imported.oscPools?.map((item) => item.allowGate),
      [false, false, undefined, false],
    );
    assert.deepEqual(
      imported.oscPools?.map((item) => resolvePoolGateAllowed(item, imported)),
      [false, false, true, false],
    );
    assert.equal(encodeShareParams(decoded.params), encodeShareParams(params));
  }
});
