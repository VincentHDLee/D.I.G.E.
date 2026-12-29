/**
 * 全量校验，运行 pnpm exec tsx scripts/selftest-uniform-binary.mjs。
 * 从实际格阵还原二进制分流比例，再用事件时间表独立核对每种初相。
 * 产品按格位走累加器，这里只在点火与熄火时推进时间。
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CONSTANTS, FUELS } from "../src/utils/constants.ts";
import { buildBinaryBlueprintGrid } from "../src/utils/uniformBinaryBlueprint.ts";
import { evaluateUniformBinary } from "../src/utils/uniformBinaryPower.ts";

const source = JSON.parse(
  readFileSync(
    new URL("../src/config/akedata.generated.json", import.meta.url),
    "utf8",
  ),
);
assert.equal(CONSTANTS.BELT_INTERVAL, 2);
assert.equal(CONSTANTS.BASE_POWER, 200);
assert.equal(CONSTANTS.BATTERY_CAPACITY, 100000);
for (const [id, data] of Object.entries({
  ...source.fuels,
  ore: source.oreFuel,
})) {
  assert.equal(FUELS[id].power, data.powerW, id);
  assert.equal(FUELS[id].burnTime, data.burnTimeSec, id);
}

// 通过每个模块时，走上路的份额变为 (原上路份额 + bit) / 2。
function numeratorFromGrid(plan) {
  const grid = buildBinaryBlueprintGrid(plan);
  const mid = grid.hasTopLoop ? 3 : 1;
  let fraction = 0;
  let bitString = "";
  for (let col = 0; col < grid.columns; col++) {
    const cell = grid.cells[mid][col];
    if (!cell) continue;
    const up = cell.face === "UP";
    assert.equal(cell.face, up ? "UP" : "DOWN");
    assert.equal(
      grid.cells[mid - 1][col].partId,
      up ? "converger" : "splitter",
    );
    assert.equal(
      grid.cells[mid + 1][col].partId,
      up ? "splitter" : "converger",
    );
    fraction = (fraction + Number(up)) / 2;
    bitString += Number(up);
  }
  assert.equal(bitString, plan.effectiveLsbBits);
  assert.equal("0".repeat(plan.omittedLowZeros) + bitString, plan.lsbBits);
  return fraction * 2 ** plan.bits;
}

function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}

function eventReference(x, k, power) {
  const d = 3 * 2 ** k;
  const div = gcd(x, d);
  const rotations = gcd(d, 24 * x);
  const seconds = (50 * d) / rotations;
  const count = (24 * x) / rotations;
  const starts = new Int32Array(count + 8);
  let best = Infinity,
    worst = 0,
    peak = 0;
  // 从第 j 次命中反求占用第几个输入物品，每过 24 件插入一个空格。
  // 上一周期最后 8 次已覆盖所有跨界燃烧（最快每三格才点火一次）。
  for (let phase = 0; phase < rotations; phase += div) {
    let out = 0;
    for (let j = 1 - 8; j <= count; j++) {
      const index = Math.ceil((j * d - phase) / x) - 1;
      starts[out++] = 2 * (index + Math.floor(index / 24));
    }
    let start = 8,
      end = 0;
    while (starts[end] + 40 <= 0) end++;
    let e = 0,
      lo = 0,
      hi = 0,
      prev = 0;
    while (prev < seconds) {
      const on = start < out ? starts[start] : seconds;
      const off = end < out ? starts[end] + 40 : seconds;
      const next = Math.min(on, off, seconds);
      e += (next - prev) * ((start - end) * power - 5 * x);
      lo = Math.min(lo, e);
      hi = Math.max(hi, e);
      if (next === on) start++;
      if (next === off) end++;
      if (next < seconds) peak = Math.max(peak, start - end);
      prev = next;
    }
    assert.equal(e, 0);
    best = Math.min(best, hi - lo);
    worst = Math.max(worst, hi - lo);
  }
  return {
    periodSeconds: seconds,
    cellsPerPeriod: count,
    phaseCount: rotations / div,
    bestSwingJ: best,
    worstSwingJ: worst,
    peakBurning: peak,
  };
}

for (const [fuelId, k] of [
  ["wulingMid", 12],
  ["wulingHigh", 13],
]) {
  const watts = source.fuels[fuelId].powerW;
  let phases = 0,
    lowReserve = 0,
    deficit = 0,
    oldMissed = 0,
    oldUnderCount = 0;
  const max = 2 ** k - 1;
  for (let x = 1; x <= max; x++) {
    const targetPower = 200 + 5 * x;
    const p = evaluateUniformBinary({ fuelId, targetPower });
    const label = `${fuelId} ${targetPower} W`;
    assert.equal(p.status, "ok", label);
    assert.equal(numeratorFromGrid(p), x, label);
    assert.equal(p.x, x, label);
    assert.equal(p.bits, k, label);
    assert.equal(p.averagePower, targetPower, label);
    assert.equal(p.netPower, (watts * 20 * 24 * x) / (25 * 3 * 2 ** k), label);
    const ref = eventReference(x, k, watts);
    assert.deepEqual(p.cycle, ref, label);
    assert.equal(p.poolCount, Math.ceil((20 * x) / (3 * 2 ** k)), label);
    assert.equal(p.belowBatteryReserve, ref.worstSwingJ > 95000, label);
    phases += ref.phaseCount;
    if (ref.worstSwingJ > 95000) {
      lowReserve++;
      if (targetPower >= (k === 12 ? 870 : 4540)) oldMissed++;
    }
    if (ref.worstSwingJ > 100000) deficit++;
    if (Math.ceil(targetPower / watts) < p.poolCount) oldUnderCount++;
  }
  for (let targetPower = 0; targetPower <= 65535; targetPower++) {
    const residual = targetPower - 200;
    if (residual > 0 && residual <= 5 * max && residual % 5 === 0) continue;
    assert.equal(
      evaluateUniformBinary({ targetPower, fuelId }).status,
      "unavailable",
    );
  }
  console.log("uniform binary OK", {
    fuelId,
    valid: max,
    phases,
    lowReserve,
    deficit,
    oldMissed,
    oldUnderCount,
  });
}
