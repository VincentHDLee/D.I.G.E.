import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CalcParams, SolutionResult } from "../types/calc";
import { buildCandidateSignature } from "./candidateSignature";
import { buildSudokuDecisionMatrix, compareSolutions } from "./decisionMatrix";
import { DEFAULT_PARAMS } from "./defaultParams";
import { FactoryDesigner } from "./FactoryDesigner";

/** 比较器专用轻量输入，不冒充工厂模拟或真实游戏验证。 */
function fixture(
  id: string,
  waste: number,
  totalSplitters: number,
): SolutionResult & { id: string } {
  return {
    id,
    waste,
    totalSplitters,
    branchCount: 2,
    variance: 0,
    baseConfig: { totalPower: 0, generators: 0, belts: 0 },
    fuel: { id },
  } as SolutionResult & { id: string };
}

describe("候选比较顺序", () => {
  it("固定浪费档之后的分级比较保持可传递的三元顺序", () => {
    const a = fixture("a", 0, 2);
    const b = fixture("b", 6, 1);
    const c = fixture("c", 2, 1);
    const expected = ["c", "a", "b"];
    const permutations = [
      [a, b, c],
      [a, c, b],
      [b, a, c],
      [b, c, a],
      [c, a, b],
      [c, b, a],
    ];
    for (const choices of permutations) {
      const ordered = [...choices].sort((one, other) =>
        compareSolutions(one, other),
      );
      assert.deepEqual(
        ordered.map(({ id }) => id),
        expected,
      );
    }
  });

  it("真实候选集的排序不依赖输入排列", () => {
    const params: CalcParams = {
      ...structuredClone(DEFAULT_PARAMS),
      targetPower: 7665,
      factoryRegion: "wuling",
      primaryFuelId: "wulingMid",
      autoPlanBasePools: true,
    };
    const designer = new FactoryDesigner(params);
    const candidates = designer.solveCandidates();
    const secondaryId = designer.secondaryFuel?.id;

    const oddEven = candidates
      .filter((_, index) => index % 2 === 0)
      .concat(candidates.filter((_, index) => index % 2 !== 0));
    const permutations = [
      candidates,
      [...candidates].reverse(),
      oddEven,
      candidates.slice(850).concat(candidates.slice(0, 850)),
    ];
    const signatures = (choices: SolutionResult[]) =>
      choices
        .slice()
        .sort((a, b) => compareSolutions(a, b, secondaryId))
        .map(buildCandidateSignature);
    const expected = signatures(permutations[0]);
    for (const choices of permutations.slice(1)) {
      const actual = signatures(choices);
      const mismatch = expected.findIndex(
        (value, index) => actual[index] !== value,
      );
      assert.equal(
        mismatch,
        -1,
        mismatch < 0
          ? ""
          : `第 ${mismatch} 项顺序不同：${expected[mismatch]} vs ${actual[mismatch]}`,
      );
    }
  });

  it("保留纯常驻右上特权和右下废格", () => {
    const pureBase = {
      ...fixture("pureBase", 900, 1),
      branchCount: 0,
      oscillating: [],
    };
    const oscillating = {
      ...fixture("oscillating", 600, 2),
      // 仅让该轻量测试值满足“非纯常驻”判定，不用于真实仿真或功率求解。
      oscillating: [{ denominator: 6, phaseOffsetCells: 0, power: 500 }],
    };
    const deadCorner = {
      ...fixture("deadCorner", 600, 2),
      oscillating: [{ denominator: 6, phaseOffsetCells: 0, power: 400 }],
    };
    deadCorner.branchCount = 3;
    const mixed = buildSudokuDecisionMatrix([
      pureBase,
      oscillating,
      deadCorner,
    ]);
    assert.equal(mixed.matrix[0]?.[2], pureBase);
    assert.equal(mixed.matrix[2]?.[2], null);
  });
});
it("安全分档仅在同一浪费档内优先于设备成本", () => {
  const safe = { ...fixture("safe", 2, 8), minBatteryPercent: 15 };
  const thin = { ...fixture("thin", 0, 1), minBatteryPercent: 5.6 };
  assert.ok(compareSolutions(safe, thin) < 0);
  assert.ok(compareSolutions({ ...safe, waste: 3 }, thin) > 0);
  assert.ok(compareSolutions({ ...safe, minBatteryPercent: 14.9 }, thin) > 0);
});
it("副燃料耗量近邻与方差反序时仍可传递", () => {
  const items = [0, 0.00008, 0.00016].map(
    (rate, i) =>
      ({
        ...fixture(String(i), 1, 1),
        variance: 3 - i,
        fuelBOM: [{ fuelId: "secondary", oscRatePerMin: rate }],
      }) as unknown as SolutionResult,
  );
  for (const a of items)
    for (const b of items)
      for (const c of items) {
        if (
          compareSolutions(a, b, "secondary") < 0 &&
          compareSolutions(b, c, "secondary") < 0
        )
          assert.ok(compareSolutions(a, c, "secondary") < 0);
      }
});
