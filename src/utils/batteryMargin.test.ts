import assert from "node:assert/strict";
import { it } from "node:test";
import { batteryMargin, poolWasteThresholds } from "./batteryMargin";

for (const [percent, kj, band] of [
  [4, -1, "red"],
  [5, 0, "yellow"],
  [5.6, 0.6, "yellow"],
  [8, 3, "yellow"],
  [14.9, 9.9, "yellow"],
  [15, 10, "normal"],
  [72.8, 67.8, "normal"],
] as const) {
  it(`最低 ${percent}%`, () => {
    const result = batteryMargin(percent);
    assert.ok(result);
    assert.ok(Math.abs(result.kj - kj) < 1e-9);
    assert.equal(result.band, band);
  });
}
it("非数值不显示，预检保留20W裕量", () => {
  assert.equal(batteryMargin(NaN), null);
  assert.equal(batteryMargin(null), null);
  assert.deepEqual(poolWasteThresholds({ remW: 2000, tOff: 100 }, 20), {
    requiredWaste: 1070,
    warnWaste: 1170,
  });
});
