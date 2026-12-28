/** 用统一的容量、硬线和推荐线计算最低储电相对硬线的余量。 */
import { GAME_CONFIG } from "../config/game";

const capacity = GAME_CONFIG.grid.batteryCapacity;
const cutoff = GAME_CONFIG.solver.minBatteryPercent;
const recommended = 15;
export const POOL_WARN_USABLE_J = (capacity * (100 - cutoff)) / 100;
export const POOL_GUARD_USABLE_J = (capacity * (100 - recommended)) / 100;
export function batteryMargin(percent: number | null) {
  if (percent === null || !Number.isFinite(percent)) return null;
  const kj = ((percent - cutoff) * capacity) / 100000;
  const band =
    percent < cutoff ? "red" : percent < recommended ? "yellow" : "normal";
  return { kj, band, percent };
}

/** 预检额外留出功率裕量，不能用显示层取整后的电量反推。 */
export function poolWasteThresholds(
  need: { remW: number; tOff: number },
  reserveW: number,
) {
  return {
    requiredWaste: need.remW - POOL_WARN_USABLE_J / need.tOff + reserveW,
    warnWaste: need.remW - POOL_GUARD_USABLE_J / need.tOff + reserveW,
  };
}
