/**
 * 求解器输出特征快照（一句话定位：**给"拆分/改写求解器"留一条能立刻发现行为变化的安全绳**）。
 *
 * 现有回归验的是个别断言；这份快照验的是"整组候选的关键指标"，包括：
 * 候选数量、每个方案的发电量 / 冗余 / 周期 / 最低电量 / 分支数 / 分流器数，
 * 以及按指标排序后的整体指纹。
 *
 * 它不保证"更优"，只保证"没变"——所以任何一条对不上，都必须先解释清是预期内的
 * 行为变化，再更新基线，而不是顺手把期望值改掉。
 *
 * 运行：pnpm exec tsx scripts/selftest-solver-snapshot.mjs
 * 更新基线：pnpm exec tsx scripts/selftest-solver-snapshot.mjs --print
 */
import assert from "node:assert/strict";
import { buildCandidateSignature } from "../src/utils/candidateSignature.ts";
import { buildSudokuDecisionMatrix } from "../src/utils/decisionMatrix.ts";
import { DEFAULT_PARAMS } from "../src/utils/defaultParams.ts";
import { FactoryDesigner } from "../src/utils/FactoryDesigner.ts";

const PRINT = process.argv.includes("--print");

/** 典型场景：覆盖"只有常驻"、"池参与"、"混合燃料"三类构造 */
const SCENARIOS = [
  {
    id: "wuling-7665-high-mid",
    params: {
      ...DEFAULT_PARAMS,
      targetPower: 7665,
      factoryRegion: "wuling",
      primaryFuelId: "wulingHigh",
      secondaryFuelId: "wulingMid",
      autoPlanBasePools: true,
      oscPools: [],
    },
  },
  {
    id: "valley-5800-high",
    params: {
      ...DEFAULT_PARAMS,
      targetPower: 5800,
      factoryRegion: "valley",
      primaryFuelId: "valleyHigh",
      secondaryFuelId: "none",
      autoPlanBasePools: true,
      oscPools: [],
    },
  },
  {
    id: "wuling-8375-mid-low-pool",
    params: {
      ...DEFAULT_PARAMS,
      targetPower: 8375,
      factoryRegion: "wuling",
      primaryFuelId: "wulingMid",
      secondaryFuelId: "wulingLow",
      autoPlanBasePools: true,
      oscPools: [
        {
          id: "pool_1",
          fuelId: "valleyHigh",
          enabled: true,
          deviceLimit: 48,
          maxPerMin: 1.2,
          preferUse: false,
          lockFeedRate: false,
        },
      ],
      manualBaseLines: [{ id: "mbl_1", fuelId: "wulingHigh", count: 1 }],
    },
  },
];

/** 单方案的稳定指纹：只取影响验收的指标，浮点保留两位 */
function solutionKey(solution) {
  return [
    solution.avgPower.toFixed(2),
    solution.waste.toFixed(2),
    solution.period,
    solution.minBatteryPercent.toFixed(2),
    solution.branchCount,
    solution.totalSplitters,
  ].join("|");
}

/** 整组指纹：排序后拼接再取 FNV-1a，避免依赖候选顺序 */
function collectionHash(keys) {
  const sorted = [...keys].sort();
  let hash = 2166136261;
  const input = sorted.join("\n");
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${sorted.length}:${(hash >>> 0).toString(36)}`;
}

/** 期望基线；更新时用 --print 生成 */
const BASELINES = {
  "wuling-7665-high-mid": "204:1e98qqs",
  "valley-5800-high": "582:137jgzp",
  "wuling-8375-mid-low-pool": "1228:1nkwxpe",
};

const results = {};
const picks = {};

for (const scenario of SCENARIOS) {
  const candidates = new FactoryDesigner(scenario.params).solveCandidates();
  const { matrix, defaultSelection } = buildSudokuDecisionMatrix(
    candidates,
    scenario.params.secondaryFuelId,
  );
  picks[scenario.id] = [
    defaultSelection,
    matrix
      .flat()
      .map((c) =>
        c ? collectionHash([solutionKey(c), buildCandidateSignature(c)]) : null,
      ),
  ];

  const keys = candidates.map(solutionKey);
  results[scenario.id] = collectionHash(keys);
}

if (PRINT) {
  console.log(JSON.stringify(picks));
  for (const [id, hash] of Object.entries(results)) {
    console.log(`${id}: "${hash}"`);
  }
  process.exit(0);
}

// 各行依次保存默认坐标与九宫格行优先签名，独立于候选集合指纹。
assert.deepEqual(picks, {
  "wuling-7665-high-mid": [
    { row: 1, col: 0 },
    [
      "2:u9z6lg",
      "2:16pitr3",
      "2:1guq583",
      "2:1aeaqcy",
      "2:105hutl",
      "2:1scros9",
      "2:jin6wk",
      "2:1lv6pnm",
      null,
    ],
  ],
  "valley-5800-high": [
    { row: 0, col: 0 },
    [
      "2:el68h4",
      "2:l9611x",
      "2:3hx6xt",
      "2:d9pxen",
      "2:19218xu",
      "2:1hzi95w",
      null,
      "2:ufta4l",
      null,
    ],
  ],
  "wuling-8375-mid-low-pool": [
    { row: 1, col: 0 },
    [
      "2:1ffgiyx",
      "2:1mfsd00",
      "2:988zjm",
      "2:3pxjpz",
      "2:1cjadii",
      "2:1md2l4v",
      null,
      "2:8fjkam",
      null,
    ],
  ],
});
for (const scenario of SCENARIOS) {
  const expected = BASELINES[scenario.id];
  assert.ok(expected, `${scenario.id}: 基线为空，请先跑 --print 生成并写入`);
  assert.equal(
    results[scenario.id],
    expected,
    `${scenario.id}: 候选集合特征发生变化（${results[scenario.id]} vs ${expected}）`,
  );
}

console.log(
  `selftest-solver-snapshot: OK; ${Object.entries(results)
    .map(([id, hash]) => `${id}=${hash}`)
    .join(" ")}`,
);
