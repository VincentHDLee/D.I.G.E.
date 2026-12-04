#!/usr/bin/env node
/**
 * 比例保真自测：输入的份额是否真的被"达成"。
 *
 *   node scripts/selftest-ratio-fidelity.mjs
 *
 * 覆盖：目标功率 5000–11000（步长 500），中武/高武 份额 n + m = 12，
 * 逐组合检查方案的实际速率比是否等于请求的份额比。
 *
 * 判定口径：
 *   - 期望比 = n : m
 *   - 实际比 = 各燃料每分钟消耗之比
 *   - 偏差 = |max/min − 1|，与界面用的比值偏差一致
 */
import { solveSeparateFeed } from "../src/utils/feedRatio/ratioSearch.ts";

const POWERS = [];
for (let power = 5000; power <= 11000; power += 500) POWERS.push(power);

const PAIRS = [
  [1, 11],
  [3, 9],
  [6, 6],
  [9, 3],
  [11, 1],
];

const FUELS = [
  { key: "mid", fuelId: "wulingMid", label: "中武" },
  { key: "high", fuelId: "wulingHigh", label: "高武" },
];

const deviationOf = (rates) => {
  const positive = rates.filter((rate) => rate > 0);
  if (positive.length < 2) return Number.POSITIVE_INFINITY;
  const max = Math.max(...positive);
  const min = Math.min(...positive);
  return Math.abs(max / min - 1) * 100;
};

let failures = 0;
let checked = 0;
const rows = [];

for (const power of POWERS) {
  for (const [n, m] of PAIRS) {
    checked += 1;
    const parts = [
      { fuelId: FUELS[0].fuelId, share: n },
      { fuelId: FUELS[1].fuelId, share: m },
    ];
    const solution = solveSeparateFeed({
      region: "wuling",
      parts,
      targetPowerW: power,
      ratioTolerancePct: 0,
    });
    const plan = solution.plans[0];
    if (!plan) {
      failures += 1;
      rows.push({ power, ratio: `${n}:${m}`, got: "无方案", ok: false });
      continue;
    }
    const rates = plan.actualRates.map((rate) => rate.ratePerMin);
    const expectedDeviation = deviationOf([n, m]);
    const actualDeviation = deviationOf(rates);
    const ok = Math.abs(actualDeviation - expectedDeviation) < 0.5;
    if (!ok) failures += 1;
    rows.push({
      power,
      ratio: `${n}:${m}`,
      got: rates.map((rate) => rate.toFixed(2)).join("/"),
      dev: actualDeviation.toFixed(2),
      want: expectedDeviation.toFixed(2),
      ok,
    });
  }
}

console.table(rows.slice(0, 40));
console.log(
  `\n共检查 ${checked} 组，偏差不符 ${failures} 组${failures === 0 ? "（全部通过）" : ""}`,
);
if (failures > 0) process.exitCode = 1;
