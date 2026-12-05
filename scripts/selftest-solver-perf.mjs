/**
 * 求解器性能与规模守卫。
 *
 * 目的：给"一次完整候选搜索"留一条可复现的基线——
 * 候选数漂移说明求解逻辑变了，耗时暴涨说明有性能退化。
 * 断言故意留得很宽（CI 机器性能波动大），只拦病态回归；实际数字会打印出来供对照。
 *
 * 运行：pnpm exec tsx scripts/selftest-solver-perf.mjs
 */
import assert from "node:assert/strict";
import { DEFAULT_PARAMS } from "../src/utils/defaultParams.ts";
import { FactoryDesigner } from "../src/utils/FactoryDesigner.ts";

/** 典型场景：武陵高武 + 中武，系统规划常驻，目标 7665 W */
const params = {
  ...DEFAULT_PARAMS,
  targetPower: 7665,
  factoryRegion: "wuling",
  primaryFuelId: "wulingHigh",
  secondaryFuelId: "wulingMid",
  autoPlanBasePools: true,
};

/** 候选数基线（默认参数形态下的一次完整搜索） */
const GOLDEN_CANDIDATES = 204;
/** 单次搜索耗时上限：宽松阈值，只拦数量级退化 */
const MAX_MS = 2000;

const timings = [];
let candidateCount = 0;

for (let run = 0; run < 4; run += 1) {
  const startedAt = performance.now();
  const candidates = new FactoryDesigner(params).solveCandidates();
  const elapsed = performance.now() - startedAt;
  candidateCount = candidates.length;
  // 第一次含 JIT 预热，不计入统计
  if (run > 0) timings.push(elapsed);
}

timings.sort((left, right) => left - right);
const median = timings[Math.floor(timings.length / 2)];

assert.equal(
  candidateCount,
  GOLDEN_CANDIDATES,
  `候选数应与基线一致，实际 ${candidateCount}`,
);
assert.ok(
  median < MAX_MS,
  `单次搜索中位数应低于 ${MAX_MS}ms，实际 ${median.toFixed(1)}ms`,
);

console.log(
  `selftest-solver-perf: OK; candidates=${candidateCount} ` +
    `median=${median.toFixed(1)}ms range=${timings[0].toFixed(1)}–${timings[timings.length - 1].toFixed(1)}ms`,
);
